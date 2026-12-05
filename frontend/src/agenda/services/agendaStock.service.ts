import { apiCall } from '@/utils/api';

export type AgendaStockUnit = 'un' | 'ml' | 'g';

export type AgendaStockProduct = {
  id: string;
  name: string;

  // cadastro completo
  category: string;
  unit: AgendaStockUnit;
  sku: string;
  barcode?: string | null;
  supplier?: string | null;

  // tipo de uso (pode marcar os dois)
  usedInServices: boolean;
  soldToCustomer: boolean;

  stockQuantity: number;
  lowStockThreshold: number;
  active: boolean;

  // opcional
  location?: string | null;
  expiresAt?: string | null; // ISO date

  // custos e preços
  averageCost?: number | null;
  salePrice?: number | null;
  barberCommissionMode?: 'percent' | 'fixed';
  barberCommissionPercent?: number;
  barberCommissionFixedValue?: number;

  // legado (para compat)
  type?: 'service_consumable' | 'sellable';
};

export type AgendaStockMovementType = 'in' | 'out';
export type AgendaStockMovementReason = 'manual_entry' | 'manual_exit' | 'service_consumption' | 'sale';

export type AgendaStockMovement = {
  id: string;
  at: string;
  productId: string;
  type: AgendaStockMovementType;
  quantity: number;
  reason: AgendaStockMovementReason;
  meta?: any;
};

function toNumber(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeUnit(raw: any): AgendaStockUnit {
  const u = String(raw || '').trim().toLowerCase();
  if (u === 'ml') return 'ml';
  if (u === 'g') return 'g';
  return 'un';
}

function normalizeIsoDate(raw: any): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeProduct(raw: any): AgendaStockProduct | null {
  const id = String(raw?.id || '').trim();
  const name = String(raw?.name || raw?.nome || '').trim();
  if (!id || !name) return null;

  const category = String(raw?.category || raw?.categoria || '').trim();
  const unit = normalizeUnit(raw?.unit ?? raw?.unidade);
  const sku = String(raw?.sku || raw?.codigoInterno || '').trim();
  const barcode = raw?.barcode != null ? String(raw.barcode).trim() || null : raw?.codigoBarras != null ? String(raw.codigoBarras).trim() || null : null;
  const supplier = raw?.supplier != null ? String(raw.supplier).trim() || null : raw?.fornecedor != null ? String(raw.fornecedor).trim() || null : null;

  const legacyTypeRaw = String(raw?.type || '').trim();
  const legacyType: 'service_consumable' | 'sellable' | undefined = legacyTypeRaw === 'sellable' ? 'sellable' : legacyTypeRaw === 'service_consumable' ? 'service_consumable' : undefined;

  const usedInServicesRaw = raw?.usedInServices;
  const soldToCustomerRaw = raw?.soldToCustomer;
  const usedInServices = typeof usedInServicesRaw === 'boolean' ? usedInServicesRaw : legacyType ? legacyType === 'service_consumable' : true;
  const soldToCustomer = typeof soldToCustomerRaw === 'boolean' ? soldToCustomerRaw : legacyType ? legacyType === 'sellable' : false;

  const stockQuantity = Math.max(0, toNumber(raw?.stockQuantity ?? raw?.qty ?? 0, 0));
  const lowStockThreshold = Math.max(0, toNumber(raw?.lowStockThreshold ?? raw?.min ?? 0, 0));
  const active = typeof raw?.active === 'boolean' ? raw.active : true;

  const location = raw?.location != null ? String(raw.location).trim() || null : raw?.local != null ? String(raw.local).trim() || null : null;
  const expiresAt = normalizeIsoDate(raw?.expiresAt ?? raw?.validade);

  const averageCost = raw?.averageCost != null && raw.averageCost !== '' ? toNumber(raw.averageCost, 0) : raw?.custoMedio != null && raw.custoMedio !== '' ? toNumber(raw.custoMedio, 0) : null;
  const salePrice = raw?.salePrice != null && raw.salePrice !== '' ? toNumber(raw.salePrice, 0) : raw?.price != null && raw.price !== '' ? toNumber(raw.price, 0) : raw?.precoVenda != null && raw.precoVenda !== '' ? toNumber(raw.precoVenda, 0) : null;

  const barberCommissionModeRaw = String(raw?.barberCommissionMode ?? raw?.commissionModeBarber ?? raw?.productCommissionMode ?? '').trim().toLowerCase();
  const barberCommissionPercentRaw = raw?.barberCommissionPercent ?? raw?.commissionPercentBarber ?? raw?.productCommissionPercent;
  const barberCommissionFixedValueRaw = raw?.barberCommissionFixedValue ?? raw?.commissionFixedValueBarber ?? raw?.productCommissionFixedValue;

  const barberCommissionPercent = Math.max(0, toNumber(barberCommissionPercentRaw, 0));
  const barberCommissionFixedValue = Math.max(0, toNumber(barberCommissionFixedValueRaw, 0));

  const barberCommissionMode: 'percent' | 'fixed' =
    barberCommissionModeRaw === 'fixed' || barberCommissionModeRaw === 'fixo'
      ? 'fixed'
      : !barberCommissionModeRaw && barberCommissionFixedValue > 0 && barberCommissionPercent <= 0
        ? 'fixed'
        : 'percent';

  return {
    id,
    name,
    category,
    unit,
    sku,
    barcode,
    supplier,
    usedInServices,
    soldToCustomer,
    stockQuantity,
    lowStockThreshold,
    active,
    location,
    expiresAt,
    averageCost,
    salePrice,
    barberCommissionMode,
    barberCommissionPercent,
    barberCommissionFixedValue,
    type: legacyType,
  };
}

function normalizeMovement(raw: any): AgendaStockMovement | null {
  const id = String(raw?.id || '').trim();
  const at = String(raw?.at || '').trim();
  const productId = String(raw?.productId || '').trim();
  if (!id || !at || !productId) return null;

  const type: AgendaStockMovementType = String(raw?.type || '').trim() === 'in' ? 'in' : 'out';
  const reasonRaw = String(raw?.reason || '').trim();
  const reason: AgendaStockMovementReason =
    reasonRaw === 'manual_entry' || reasonRaw === 'manual_exit' || reasonRaw === 'service_consumption' || reasonRaw === 'sale'
      ? reasonRaw
      : 'manual_exit';

  const quantity = Math.max(0, toNumber(raw?.quantity ?? raw?.qty ?? 0, 0));

  return {
    id,
    at,
    productId,
    type,
    quantity,
    reason,
    meta: raw?.meta,
  };
}

export async function getAgendaStockProducts(): Promise<AgendaStockProduct[]> {
  const resp = await apiCall<{ success: boolean; products: unknown[] }>({ endpoint: '/agenda/stock/products', method: 'GET' });
  const raw = (resp as any)?.products;
  if (!Array.isArray(raw)) return [];

  return raw.map(normalizeProduct).filter(Boolean) as AgendaStockProduct[];
}

export async function saveAgendaStockProducts(list: AgendaStockProduct[]) {
  return apiCall<{ success: boolean; products: AgendaStockProduct[] }>({ endpoint: '/agenda/stock/products', method: 'PUT', data: { products: list } });
}

export async function getAgendaStockMovements(): Promise<AgendaStockMovement[]> {
  const resp = await apiCall<{ success: boolean; movements: unknown[] }>({ endpoint: '/agenda/stock/movements', method: 'GET' });
  const raw = (resp as any)?.movements;
  if (!Array.isArray(raw)) return [];

  return raw.map(normalizeMovement).filter(Boolean) as AgendaStockMovement[];
}

export async function saveAgendaStockMovements(list: AgendaStockMovement[]) {
  return apiCall<{ success: boolean; movements: AgendaStockMovement[] }>({ endpoint: '/agenda/stock/movements', method: 'PUT', data: { movements: list } });
}
