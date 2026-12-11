import { prisma } from '../../infra/prisma';
import { Prisma } from '@prisma/client';
import { runDbTransaction } from '../../infra/dbRetry';
import { createHash } from 'crypto';

export const JSON_KEYS = {
  services: 'agenda_services',
  professionals: 'agenda_professionals',
  stockProducts: 'agenda_stock_products',
  stockMovements: 'agenda_stock_movements',
  attendances: 'agenda_attendances',
} as const;
export function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
export function toBoolean(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}
export function asObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};
}
export async function getJsonArray(companyId: string, settingKey: string): Promise<any[]> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey } },
    select: { configValue: true },
  });
  return Array.isArray(row?.configValue) ? (row.configValue as any[]) : [];
}
export async function mirrorJsonArray(tx: Prisma.TransactionClient, companyId: string, settingKey: string, value: any[]) {
  await tx.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey } },
    create: { companyId, settingKey, configValue: value as any },
    update: { configValue: value as any },
  });
}
export function normalizeService(raw: any) {
  const id = String(raw?.id || raw?.legacyId || '').trim();
  const name = String(raw?.name || raw?.nome || '').trim();
  if (!id || !name) return null;
  const metadata = {
    category: String(raw?.category || raw?.categoria || '').trim(),
    description: String(raw?.description || raw?.descricao || '').trim() || null,
    imageUrl: String(raw?.imageUrl || raw?.imagemUrl || raw?.photoUrl || '').trim() || null,
    consumables: Array.isArray(raw?.consumables) ? raw.consumables : [],
    enabledProfessionalIds: Array.isArray(raw?.enabledProfessionalIds)
      ? raw.enabledProfessionalIds
      : Array.isArray(raw?.professionals)
        ? raw.professionals
        : [],
    deposit: raw?.deposit && typeof raw.deposit === 'object' ? raw.deposit : { enabled: false },
    channels: raw?.channels && typeof raw.channels === 'object' ? raw.channels : { site: true, totem: true, ai: true },
    quoteOnly: raw?.quoteOnly === true,
  };
  return {
    id,
    name,
    durationMinutes: Math.max(1, Math.round(toNumber(raw?.durationMinutes ?? raw?.duracaoMinutos ?? raw?.duration, 30))),
    price: Math.max(0, toNumber(raw?.price ?? raw?.preco, 0)),
    active: toBoolean(raw?.active, true),
    metadata,
  };
}
export function serviceToApi(row: any) {
  const meta = asObject(row.metadata);
  return {
    id: row.legacyId,
    name: row.name,
    category: String(meta.category || ''),
    description: meta.description ?? null,
    durationMinutes: Number(row.durationMinutes || 30),
    price: Number(row.price || 0),
    imageUrl: meta.imageUrl ?? null,
    consumables: Array.isArray(meta.consumables) ? meta.consumables : [],
    enabledProfessionalIds: Array.isArray(meta.enabledProfessionalIds) ? meta.enabledProfessionalIds : [],
    deposit: meta.deposit && typeof meta.deposit === 'object' ? meta.deposit : { enabled: false },
    channels: meta.channels && typeof meta.channels === 'object' ? meta.channels : { site: true, totem: true, ai: true },
    quoteOnly: meta.quoteOnly === true,
    active: row.active !== false,
  };
}
export async function listBarberServices(companyId: string) {
  let rows = await prisma.barberService.findMany({ where: { companyId }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  if (!rows.length) {
    const legacy = (await getJsonArray(companyId, JSON_KEYS.services)).map(normalizeService).filter(Boolean) as any[];
    if (legacy.length) {
      await replaceBarberServices(companyId, legacy.map((s) => serviceToApi({ ...s, legacyId: s.id })), { mirror: false });
      rows = await prisma.barberService.findMany({ where: { companyId }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
    }
  }
  return rows.map(serviceToApi);
}
export async function replaceBarberServices(companyId: string, input: any[], options: { mirror?: boolean } = {}) {
  const services = input.map(normalizeService).filter(Boolean) as ReturnType<typeof normalizeService>[];
  const apiServices = services.map((s) => serviceToApi({ ...s, legacyId: s!.id }));
  await runDbTransaction('barber_services_replace', async (tx) => {
    const ids = services.map((s) => s!.id);
    if (ids.length) {
      await tx.barberService.updateMany({ where: { companyId, legacyId: { notIn: ids } }, data: { active: false } });
    }
    for (const s of services) {
      if (!s) continue;
      await tx.barberService.upsert({
        where: { companyId_legacyId: { companyId, legacyId: s.id } },
        create: { companyId, legacyId: s.id, name: s.name, durationMinutes: s.durationMinutes, price: s.price, active: s.active, metadata: s.metadata as any },
        update: { name: s.name, durationMinutes: s.durationMinutes, price: s.price, active: s.active, metadata: s.metadata as any },
      });
    }
    if (options.mirror !== false) await mirrorJsonArray(tx, companyId, JSON_KEYS.services, apiServices);
  }, { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return apiServices;
}
const MAX_WORKS = 12;
/** Fotos de trabalhos do profissional: URLs http(s) ou caminho do próprio site (o upload devolve /api/public/media/...), no máximo 12. */
export function normalizeWorkUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u) || /^\/(?![/\\])/.test(u)).slice(0, MAX_WORKS);
}
export function normalizeProfessional(raw: any) {
  const id = String(raw?.id || raw?.legacyId || '').trim();
  const name = String(raw?.name || raw?.nome || '').trim();
  if (!id || !name) return null;
  const workingHours = Array.isArray(raw?.workingHours)
    ? raw.workingHours
        .map((w: any) => ({
          weekday: Number(w?.weekday),
          start: String(w?.start || '').trim(),
          end: String(w?.end || '').trim(),
        }))
        .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end)
    : [];
  return {
    id,
    name,
    specialty: String(raw?.specialty || raw?.especialidade || '').trim() || null,
    active: toBoolean(raw?.active, true),
    workingHours,
    metadata: {
      photoUrl: String(raw?.photoUrl || raw?.foto || raw?.avatarUrl || '').trim(),
      services: Array.isArray(raw?.services) ? raw.services.map((s: any) => String(s || '').trim()).filter(Boolean) : [],
      timeOff: Array.isArray(raw?.timeOff) ? raw.timeOff : [],
      contractType: raw?.contractType,
      commissionPercent: raw?.commissionPercent ?? null,
      commissionFixedValue: raw?.commissionFixedValue ?? null,
      fixedSalaryMonthly: raw?.fixedSalaryMonthly ?? null,
      works: normalizeWorkUrls(raw?.works),
    },
  };
}
export function professionalToApi(row: any) {
  const meta = asObject(row.metadata);
  const schedules = Array.isArray(row.schedules) ? row.schedules : [];
  const fmtTime = (value: any) => (value instanceof Date ? value.toISOString().slice(11, 16) : String(value || '').slice(0, 5));
  return {
    id: row.legacyId,
    name: row.name,
    specialty: row.specialty || '',
    photoUrl: String(meta.photoUrl || ''),
    active: row.active !== false,
    services: Array.isArray(meta.services) ? meta.services : [],
    workingHours: schedules.map((s: any) => ({ weekday: s.weekday, start: fmtTime(s.startsAt), end: fmtTime(s.endsAt) })),
    timeOff: Array.isArray(meta.timeOff) ? meta.timeOff : [],
    contractType: meta.contractType,
    commissionPercent: meta.commissionPercent ?? null,
    commissionFixedValue: meta.commissionFixedValue ?? null,
    fixedSalaryMonthly: meta.fixedSalaryMonthly ?? null,
    works: normalizeWorkUrls(meta.works),
  };
}
export function timeToDate(value: string) {
  return new Date(`1970-01-01T${value.length === 5 ? `${value}:00` : value}.000Z`);
}
export async function listBarberProfessionals(companyId: string) {
  let rows = await prisma.barberProfessional.findMany({ where: { companyId }, include: { schedules: { where: { active: true }, orderBy: [{ weekday: 'asc' }, { startsAt: 'asc' }] } }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  if (!rows.length) {
    const legacy = (await getJsonArray(companyId, JSON_KEYS.professionals)).map(normalizeProfessional).filter(Boolean) as any[];
    if (legacy.length) {
      await replaceBarberProfessionals(companyId, legacy.map((p) => professionalToApi({ ...p, legacyId: p.id, schedules: [] })), { mirror: false });
      rows = await prisma.barberProfessional.findMany({ where: { companyId }, include: { schedules: { where: { active: true }, orderBy: [{ weekday: 'asc' }, { startsAt: 'asc' }] } }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
    }
  }
  return rows.map(professionalToApi);
}
export async function replaceBarberProfessionals(companyId: string, input: any[], options: { mirror?: boolean } = {}) {
  const professionals = input.map(normalizeProfessional).filter(Boolean) as ReturnType<typeof normalizeProfessional>[];
  const apiProfessionals = professionals.map((p) => professionalToApi({ ...p, legacyId: p!.id, schedules: p!.workingHours.map((w: any) => ({ weekday: w.weekday, startsAt: timeToDate(w.start), endsAt: timeToDate(w.end) })) }));
  await runDbTransaction('barber_professionals_replace', async (tx) => {
    const ids = professionals.map((p) => p!.id);
    if (ids.length) await tx.barberProfessional.updateMany({ where: { companyId, legacyId: { notIn: ids } }, data: { active: false } });
    for (const p of professionals) {
      if (!p) continue;
      const row = await tx.barberProfessional.upsert({
        where: { companyId_legacyId: { companyId, legacyId: p.id } },
        create: { companyId, legacyId: p.id, name: p.name, specialty: p.specialty, active: p.active, metadata: p.metadata as any },
        update: { name: p.name, specialty: p.specialty, active: p.active, metadata: p.metadata as any },
        select: { id: true },
      });
      await tx.professionalSchedule.deleteMany({ where: { companyId, professionalId: row.id } });
      for (const w of p.workingHours) {
        await tx.professionalSchedule.create({
          data: { companyId, professionalId: row.id, weekday: w.weekday, startsAt: timeToDate(w.start), endsAt: timeToDate(w.end), active: true },
        });
      }
    }
    if (options.mirror !== false) await mirrorJsonArray(tx, companyId, JSON_KEYS.professionals, apiProfessionals);
  }, { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return apiProfessionals;
}
export function normalizeStockProduct(raw: any) {
  const id = String(raw?.id || raw?.legacyId || '').trim();
  const name = String(raw?.name || raw?.nome || '').trim();
  if (!id || !name) return null;
  return {
    id,
    name,
    category: String(raw?.category || raw?.categoria || '').trim() || null,
    unit: String(raw?.unit || raw?.unidade || 'un').trim() || 'un',
    sku: String(raw?.sku || raw?.codigoInterno || '').trim() || null,
    barcode: String(raw?.barcode || raw?.codigoBarras || '').trim() || null,
    supplier: String(raw?.supplier || raw?.fornecedor || '').trim() || null,
    usedInServices: toBoolean(raw?.usedInServices, true),
    soldToCustomer: toBoolean(raw?.soldToCustomer, false),
    stockQuantity: Math.max(0, toNumber(raw?.stockQuantity ?? raw?.qty, 0)),
    lowStockThreshold: Math.max(0, toNumber(raw?.lowStockThreshold ?? raw?.min, 0)),
    averageCost: raw?.averageCost != null && raw.averageCost !== '' ? Math.max(0, toNumber(raw.averageCost, 0)) : null,
    salePrice: raw?.salePrice != null && raw.salePrice !== '' ? Math.max(0, toNumber(raw.salePrice, 0)) : null,
    active: toBoolean(raw?.active, true),
    metadata: {
      location: raw?.location ?? null,
      expiresAt: raw?.expiresAt ?? null,
      barberCommissionMode: raw?.barberCommissionMode ?? 'percent',
      barberCommissionPercent: raw?.barberCommissionPercent ?? 0,
      barberCommissionFixedValue: raw?.barberCommissionFixedValue ?? 0,
      type: raw?.type,
    },
  };
}
export function stockProductToApi(row: any) {
  const meta = asObject(row.metadata);
  return {
    id: row.legacyId,
    name: row.name,
    category: row.category || '',
    unit: row.unit || 'un',
    sku: row.sku || '',
    barcode: row.barcode || null,
    supplier: row.supplier || null,
    usedInServices: row.usedInServices !== false,
    soldToCustomer: row.soldToCustomer === true,
    stockQuantity: Number(row.stockQuantity || 0),
    lowStockThreshold: Number(row.lowStockThreshold || 0),
    active: row.active !== false,
    location: meta.location ?? null,
    expiresAt: meta.expiresAt ?? null,
    averageCost: row.averageCost == null ? null : Number(row.averageCost),
    salePrice: row.salePrice == null ? null : Number(row.salePrice),
    barberCommissionMode: meta.barberCommissionMode === 'fixed' ? 'fixed' : 'percent',
    barberCommissionPercent: Number(meta.barberCommissionPercent || 0),
    barberCommissionFixedValue: Number(meta.barberCommissionFixedValue || 0),
    type: meta.type,
  };
}
export async function listStockProducts(companyId: string) {
  let rows = await prisma.stockProduct.findMany({ where: { companyId }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  if (!rows.length) {
    const legacy = (await getJsonArray(companyId, JSON_KEYS.stockProducts)).map(normalizeStockProduct).filter(Boolean) as any[];
    if (legacy.length) {
      await replaceStockProducts(companyId, legacy.map((p) => stockProductToApi({ ...p, legacyId: p.id })), { mirror: false });
      rows = await prisma.stockProduct.findMany({ where: { companyId }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
    }
  }
  return rows.map(stockProductToApi);
}
export async function replaceStockProducts(companyId: string, input: any[], options: { mirror?: boolean } = {}) {
  const products = input.map(normalizeStockProduct).filter(Boolean) as ReturnType<typeof normalizeStockProduct>[];
  const apiProducts = products.map((p) => stockProductToApi({ ...p, legacyId: p!.id }));
  await runDbTransaction('barber_stock_products_replace', async (tx) => {
    const ids = products.map((p) => p!.id);
    if (ids.length) await tx.stockProduct.updateMany({ where: { companyId, legacyId: { notIn: ids } }, data: { active: false } });
    for (const p of products) {
      if (!p) continue;
      await tx.stockProduct.upsert({
        where: { companyId_legacyId: { companyId, legacyId: p.id } },
        create: {
          companyId, legacyId: p.id, name: p.name, category: p.category, unit: p.unit, sku: p.sku, barcode: p.barcode,
          supplier: p.supplier, usedInServices: p.usedInServices, soldToCustomer: p.soldToCustomer,
          stockQuantity: p.stockQuantity, lowStockThreshold: p.lowStockThreshold, averageCost: p.averageCost,
          salePrice: p.salePrice, active: p.active, metadata: p.metadata as any,
        },
        update: {
          name: p.name, category: p.category, unit: p.unit, sku: p.sku, barcode: p.barcode, supplier: p.supplier,
          usedInServices: p.usedInServices, soldToCustomer: p.soldToCustomer, stockQuantity: p.stockQuantity,
          lowStockThreshold: p.lowStockThreshold, averageCost: p.averageCost, salePrice: p.salePrice,
          active: p.active, metadata: p.metadata as any,
        },
      });
    }
    if (options.mirror !== false) await mirrorJsonArray(tx, companyId, JSON_KEYS.stockProducts, apiProducts);
  }, { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return apiProducts;
}
export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function stableUuid(input: string) {
  const hex = createHash('md5').update(input).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
