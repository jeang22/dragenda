import { AttendanceRecord } from './agendaAttendance.routes.types';

export function toNumber(raw: unknown, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
export function normalizeDurationMinutes(raw: unknown): number {
  const n = Math.round(toNumber(raw, 0));
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.max(5, n);
}
export function buildServiceDurationMap(raw: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const list = Array.isArray(raw) ? (raw as any[]) : [];
  for (const s of list) {
    const id = String(s?.id || '').trim();
    if (!id) continue;
    const duration = normalizeDurationMinutes(s?.durationMinutes ?? s?.duracaoMinutos ?? s?.duration);
    out.set(id, duration);
  }
  return out;
}
export function normalizeAttendances(raw: any): AttendanceRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a: any) => {
      const id = String(a?.id || '').trim();
      const bookingId = String(a?.bookingId || '').trim();
      const status: AttendanceRecord['status'] = a?.status === 'closed' ? 'closed' : 'open';
      const startedAt = String(a?.startedAt || '').trim();
      if (!id || !bookingId || !startedAt) return null;

      const metadata = a?.metadata && typeof a.metadata === 'object' && !Array.isArray(a.metadata) ? (a.metadata as any) : null;
      const discount = metadata?.discount && typeof metadata.discount === 'object' && !Array.isArray(metadata.discount) ? metadata.discount : null;
      const normalizedMetadata: AttendanceRecord['metadata'] = discount
        ? {
            discount: {
              couponCode: String(discount?.couponCode || '').trim(),
              discountPercent: discount?.discountPercent == null ? null : Number(discount.discountPercent),
              discountAmount: Math.max(0, toNumber(discount?.discountAmount, 0)),
              totalBeforeDiscount: Math.max(0, toNumber(discount?.totalBeforeDiscount, 0)),
            },
          }
        : undefined;

      const baseService = a?.baseService
        ? {
            serviceKey: String(a.baseService?.serviceKey || '').trim(),
            name: String(a.baseService?.name || '').trim(),
            unitPrice: Math.max(0, toNumber(a.baseService?.unitPrice, 0)),
            quantity: Math.max(1, Math.round(toNumber(a.baseService?.quantity, 1))),
          }
        : null;

      const extraServices = Array.isArray(a?.extraServices)
        ? a.extraServices
            .map((s: any) => ({
              serviceKey: String(s?.serviceKey || '').trim(),
              name: String(s?.name || '').trim(),
              unitPrice: Math.max(0, toNumber(s?.unitPrice, 0)),
              quantity: Math.max(1, Math.round(toNumber(s?.quantity, 1))),
            }))
            .filter((s: any) => !!s.serviceKey)
        : [];

      const extraProducts = Array.isArray(a?.extraProducts)
        ? a.extraProducts
            .map((p: any) => {
              const barberCommissionPercent = Math.max(0, toNumber(p?.barberCommissionPercent ?? p?.commissionPercentBarber ?? p?.productCommissionPercent, 0));
              const barberCommissionFixedValue = Math.max(0, toNumber(p?.barberCommissionFixedValue ?? p?.commissionFixedValueBarber ?? p?.productCommissionFixedValue, 0));
              const rawMode = String(p?.barberCommissionMode ?? p?.commissionModeBarber ?? p?.productCommissionMode ?? '').trim().toLowerCase();
              const barberCommissionMode: 'percent' | 'fixed' = rawMode === 'fixed' || (!rawMode && barberCommissionFixedValue > 0 && barberCommissionPercent <= 0) ? 'fixed' : 'percent';

              return {
                productId: String(p?.productId || '').trim(),
                name: String(p?.name || '').trim(),
                unitPrice: Math.max(0, toNumber(p?.unitPrice, 0)),
                quantity: Math.max(1, Math.round(toNumber(p?.quantity, 1))),
                barberCommissionMode,
                barberCommissionPercent,
                barberCommissionFixedValue,
              };
            })
            .filter((p: any) => !!p.productId)
        : [];

      return {
        id,
        status,
        bookingId,
        phone: a?.phone != null ? String(a.phone).trim() || null : null,
        customerName: a?.customerName != null ? String(a.customerName).trim() || null : null,
        scheduledAt: a?.scheduledAt != null ? String(a.scheduledAt).trim() || null : null,
        startedAt,
        endedAt: a?.endedAt != null ? String(a.endedAt).trim() || null : null,
        baseService: baseService && baseService.serviceKey ? baseService : null,
        professionalKey: a?.professionalKey != null ? String(a.professionalKey).trim() || null : null,
        extraServices,
        extraProducts,
        total: Math.max(0, toNumber(a?.total, 0)),
        metadata: normalizedMetadata,
      } satisfies AttendanceRecord;
    })
    .filter(Boolean) as AttendanceRecord[];
}
