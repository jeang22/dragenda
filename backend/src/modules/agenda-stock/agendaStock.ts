import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import { incrementMetric } from '../../infra/observability';

type Tx = Prisma.TransactionClient;

type AgendaServiceConsumable = {
  productId: string;
  quantity: number;
};

function toNumber(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeConsumables(raw: any): AgendaServiceConsumable[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => ({ productId: String(c?.productId || '').trim(), quantity: toNumber(c?.quantity, 0) }))
    .filter((c) => !!c.productId && Number.isFinite(c.quantity) && c.quantity > 0);
}

function isMissingRelationalStock(err: unknown) {
  const code = String((err as any)?.code || '');
  const metaCode = String((err as any)?.meta?.code || '');
  const message = String((err as any)?.message || '');
  return code === 'P2021' || metaCode === '42P01' || /stock_products|stock_movements/i.test(message);
}

async function mirrorLegacyStockQuantity(tx: Tx, companyId: string, legacyProductId: string, quantity: unknown) {
  await tx.$executeRaw`
    UPDATE company_settings
       SET config_value = (
         SELECT COALESCE(jsonb_agg(
           CASE
             WHEN elem->>'id' = ${legacyProductId}
             THEN jsonb_set(elem, '{stockQuantity}', to_jsonb((${String(quantity)})::numeric), true)
             ELSE elem
           END
         ), '[]'::jsonb)
         FROM jsonb_array_elements(config_value) elem
       ),
       updated_at = now()
     WHERE company_id = ${companyId}
       AND setting_key = 'agenda_stock_products'
       AND jsonb_typeof(config_value) = 'array'
  `;
}

async function decrementRelationalStock(
  tx: Tx,
  params: {
    companyId: string;
    legacyProductId: string;
    quantity: number;
    reason: string;
    meta?: any;
  }
) {
  const rows = await tx.$queryRaw<Array<{ id: string; stock_quantity: any }>>`
    UPDATE stock_products
       SET stock_quantity = stock_quantity - ${params.quantity},
           updated_at = now()
     WHERE company_id = ${params.companyId}
       AND legacy_id = ${params.legacyProductId}
       AND active = true
       AND stock_quantity >= ${params.quantity}
     RETURNING id, stock_quantity
  `;

  if (!rows.length) {
    const existing = await tx.$queryRaw<Array<{ id: string; stock_quantity: any }>>`
      SELECT id, stock_quantity
        FROM stock_products
       WHERE company_id = ${params.companyId}
         AND legacy_id = ${params.legacyProductId}
       LIMIT 1
    `;
    if (!existing.length) return false;
    incrementMetric('agenda_stock_contention', { companyId: params.companyId, reason: 'insufficient' });
    const err = new Error('Estoque insuficiente.');
    (err as any).statusCode = 409;
    (err as any).code = 'AGENDA_STOCK_INSUFFICIENT';
    (err as any).productId = params.legacyProductId;
    throw err;
  }

  await tx.$executeRaw`
    INSERT INTO stock_movements (company_id, product_id, movement_type, quantity, reason, meta)
    VALUES (${params.companyId}, ${rows[0].id}::uuid, 'out', ${params.quantity}, ${params.reason}, ${JSON.stringify(params.meta || {})}::jsonb)
  `;
  await mirrorLegacyStockQuantity(tx, params.companyId, params.legacyProductId, rows[0].stock_quantity);
  return true;
}

export async function consumeAgendaStockForService(
  tx: Tx,
  params: {
    companyId: string;
    serviceKey: string;
    meta?: any;
  }
) {
  const companyId = String(params.companyId || '').trim();
  const serviceKey = String(params.serviceKey || '').trim();
  if (!companyId || !serviceKey) return;

  const servicesRow = await tx.companySetting.findUnique({ where: { companyId_settingKey: { companyId, settingKey: 'agenda_services' } }, select: { configValue: true } });

  const services = Array.isArray(servicesRow?.configValue) ? (servicesRow?.configValue as any[]) : [];
  const service = services.find((s) => String(s?.id || '').trim() === serviceKey);
  const consumables = normalizeConsumables(service?.consumables);
  if (consumables.length === 0) return;

  try {
    for (const c of consumables) {
      await decrementRelationalStock(tx, {
        companyId,
        legacyProductId: c.productId,
        quantity: c.quantity,
        reason: 'service_consumption',
        meta: { serviceKey, ...params.meta },
      });
    }
    return;
  } catch (err) {
    if (!isMissingRelationalStock(err)) throw err;
    // Migration not deployed yet: fall through to legacy JSON path.
  }

  const [productsRow, movementsRow] = await Promise.all([
    tx.companySetting.findUnique({ where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_products' } }, select: { configValue: true } }),
    tx.companySetting.findUnique({ where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_movements' } }, select: { configValue: true } }),
  ]);

  const products = Array.isArray(productsRow?.configValue) ? (productsRow?.configValue as any[]) : [];
  const movements = Array.isArray(movementsRow?.configValue) ? (movementsRow?.configValue as any[]) : [];

  const byId = new Map<string, any>();
  for (const p of products) {
    const id = String(p?.id || '').trim();
    if (id) byId.set(id, p);
  }

  const nowIso = new Date().toISOString();
  for (const c of consumables) {
    const p = byId.get(c.productId);
    if (!p) continue;

    const current = Math.max(0, toNumber(p.stockQuantity ?? p.qty ?? 0, 0));
    if (current < c.quantity) {
      const err = new Error('Estoque insuficiente.');
      (err as any).statusCode = 409;
      (err as any).code = 'AGENDA_STOCK_INSUFFICIENT';
      (err as any).productId = c.productId;
      throw err;
    }
    const next = Number((current - c.quantity).toFixed(6));
    p.stockQuantity = next;

    movements.unshift({
      id: randomUUID(),
      at: nowIso,
      productId: c.productId,
      type: 'out',
      quantity: c.quantity,
      reason: 'service_consumption',
      meta: {
        serviceKey,
        ...params.meta,
      },
    });
  }

  const nextProducts = products.map((p) => {
    const id = String((p as any)?.id || '').trim();
    return id && byId.has(id) ? byId.get(id) : p;
  });

  await Promise.all([
    tx.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_products' } },
      create: { companyId, settingKey: 'agenda_stock_products', configValue: nextProducts },
      update: { configValue: nextProducts },
    }),
    tx.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_movements' } },
      create: { companyId, settingKey: 'agenda_stock_movements', configValue: movements.slice(0, 5000) },
      update: { configValue: movements.slice(0, 5000) },
    }),
  ]);
}

export async function applyAgendaStockSale(
  tx: Tx,
  params: {
    companyId: string;
    items: Array<{ productId: string; quantity: number }>;
    meta?: any;
  }
) {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) return;

  const items = Array.isArray(params.items) ? params.items : [];
  const normalized = items
    .map((i) => ({ productId: String(i?.productId || '').trim(), quantity: toNumber(i?.quantity, 0) }))
    .filter((i) => !!i.productId && Number.isFinite(i.quantity) && i.quantity > 0);
  if (normalized.length === 0) return;

  try {
    for (const item of normalized) {
      await decrementRelationalStock(tx, {
        companyId,
        legacyProductId: item.productId,
        quantity: item.quantity,
        reason: 'sale',
        meta: params.meta,
      });
    }
    return;
  } catch (err) {
    if (!isMissingRelationalStock(err)) throw err;
    // Migration not deployed yet: fall through to legacy JSON path.
  }

  const [productsRow, movementsRow] = await Promise.all([
    tx.companySetting.findUnique({ where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_products' } }, select: { configValue: true } }),
    tx.companySetting.findUnique({ where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_movements' } }, select: { configValue: true } }),
  ]);

  const products = Array.isArray(productsRow?.configValue) ? (productsRow?.configValue as any[]) : [];
  const movements = Array.isArray(movementsRow?.configValue) ? (movementsRow?.configValue as any[]) : [];

  const byId = new Map<string, any>();
  for (const p of products) {
    const id = String(p?.id || '').trim();
    if (id) byId.set(id, p);
  }

  const nowIso = new Date().toISOString();
  for (const i of normalized) {
    const p = byId.get(i.productId);
    if (!p) continue;

    const current = Math.max(0, toNumber(p.stockQuantity ?? p.qty ?? 0, 0));
    if (current < i.quantity) {
      const err = new Error('Estoque insuficiente.');
      (err as any).statusCode = 409;
      (err as any).code = 'AGENDA_STOCK_INSUFFICIENT';
      (err as any).productId = i.productId;
      throw err;
    }
    const next = Number((current - i.quantity).toFixed(6));
    p.stockQuantity = next;

    movements.unshift({
      id: randomUUID(),
      at: nowIso,
      productId: i.productId,
      type: 'out',
      quantity: i.quantity,
      reason: 'sale',
      meta: params.meta,
    });
  }

  const nextProducts = products.map((p) => {
    const id = String((p as any)?.id || '').trim();
    return id && byId.has(id) ? byId.get(id) : p;
  });

  await Promise.all([
    tx.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_products' } },
      create: { companyId, settingKey: 'agenda_stock_products', configValue: nextProducts },
      update: { configValue: nextProducts },
    }),
    tx.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_stock_movements' } },
      create: { companyId, settingKey: 'agenda_stock_movements', configValue: movements.slice(0, 5000) },
      update: { configValue: movements.slice(0, 5000) },
    }),
  ]);
}
