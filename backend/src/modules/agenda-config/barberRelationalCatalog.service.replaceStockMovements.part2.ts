import { prisma } from '../../infra/prisma';
import { runDbTransaction } from '../../infra/dbRetry';
import { Prisma } from '@prisma/client';
import { JSON_KEYS, getJsonArray, isUuid, mirrorJsonArray, stableUuid, toNumber } from './barberRelationalCatalog.service.replaceStockMovements';

export function movementToApi(row: any) {
  return {
    id: row.id,
    at: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ''),
    productId: row.product?.legacyId || row.legacyProductId || '',
    type: row.movementType === 'in' ? 'in' : 'out',
    quantity: Number(row.quantity || 0),
    reason: row.reason,
    meta: row.meta,
  };
}
export async function listStockMovements(companyId: string) {
  const rows = await prisma.stockMovement.findMany({
    where: { companyId },
    include: { product: { select: { legacyId: true } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  if (rows.length) return rows.map(movementToApi);
  return (await getJsonArray(companyId, JSON_KEYS.stockMovements)).slice(0, 500);
}
export async function replaceStockMovements(companyId: string, input: any[], options: { mirror?: boolean } = {}) {
  const movements = Array.isArray(input) ? input.slice(0, 500) : [];
  await runDbTransaction('barber_stock_movements_replace', async (tx) => {
    const incomingIds = movements
      .map((m) => {
        const id = String(m?.id || '').trim();
        if (isUuid(id)) return id;
        const legacyProductId = String(m?.productId || '').trim();
        const quantity = toNumber(m?.quantity, 0);
        if (!legacyProductId || quantity <= 0) return '';
        return stableUuid(`${companyId}:stock_movement:${id}:${legacyProductId}:${String(m?.at || '')}:${quantity}:${String(m?.reason || '')}`);
      })
      .filter(Boolean);
    if (incomingIds.length) await tx.stockMovement.deleteMany({ where: { companyId, id: { notIn: incomingIds } } });
    for (const m of movements) {
      const legacyProductId = String(m?.productId || '').trim();
      if (!legacyProductId) continue;
      const quantity = toNumber(m?.quantity, 0);
      if (quantity <= 0) continue;
      const product = await tx.stockProduct.findUnique({ where: { companyId_legacyId: { companyId, legacyId: legacyProductId } }, select: { id: true } });
      if (!product) continue;
      const id = String(m?.id || '').trim();
      const movementId = isUuid(id) ? id : stableUuid(`${companyId}:stock_movement:${id}:${legacyProductId}:${String(m?.at || '')}:${quantity}:${String(m?.reason || '')}`);
      await tx.stockMovement.upsert({
        where: { id: movementId },
        create: {
          id: movementId,
          companyId,
          productId: product.id,
          movementType: String(m?.type || '') === 'in' ? 'in' : 'out',
          quantity,
          reason: String(m?.reason || 'manual_exit').trim(),
          meta: (m?.meta || {}) as any,
          createdAt: m?.at ? new Date(m.at) : new Date(),
        },
        update: {
          productId: product.id,
          movementType: String(m?.type || '') === 'in' ? 'in' : 'out',
          quantity,
          reason: String(m?.reason || 'manual_exit').trim(),
          meta: (m?.meta || {}) as any,
        },
      });
    }
    if (options.mirror !== false) await mirrorJsonArray(tx, companyId, JSON_KEYS.stockMovements, movements);
  }, { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return movements;
}
export function comparableNumber(value: unknown, decimals = 2) {
  const n = toNumber(value, 0);
  return Number(n.toFixed(decimals));
}
