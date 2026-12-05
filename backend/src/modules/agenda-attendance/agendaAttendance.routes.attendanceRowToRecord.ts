import { prisma } from '../../infra/prisma';
import { AttendanceRecord } from './agendaAttendance.routes.types';

export function attendanceRowToRecord(row: any): AttendanceRecord {
  const services = Array.isArray(row.services) ? row.services : [];
  const products = Array.isArray(row.products) ? row.products : [];
  const base = services.find((s: any) => String(s.lineType || '').trim() === 'base') || null;
  return {
    id: String(row.legacyId || row.id),
    status: row.status === 'closed' ? 'closed' : 'open',
    bookingId: String(row.bookingId || ''),
    phone: row.phone || null,
    customerName: row.customerName || null,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    startedAt: row.startedAt ? row.startedAt.toISOString() : new Date().toISOString(),
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    baseService: base
      ? { serviceKey: base.serviceKey, name: base.name, unitPrice: Number(base.unitPrice || 0), quantity: Number(base.quantity || 1) }
      : null,
    professionalKey: row.professionalKey || null,
    extraServices: services
      .filter((s: any) => String(s.lineType || '').trim() !== 'base')
      .map((s: any) => ({ serviceKey: s.serviceKey, name: s.name, unitPrice: Number(s.unitPrice || 0), quantity: Number(s.quantity || 1) })),
    extraProducts: products.map((p: any) => ({
      productId: p.legacyProductId,
      name: p.name,
      unitPrice: Number(p.unitPrice || 0),
      quantity: Number(p.quantity || 1),
    })),
    total: Number(row.total || 0),
    metadata: row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? (row.metadata as any) : undefined,
  };
}
export async function listRelationalAttendances(companyId: string) {
  const rows = await prisma.agendaAttendance.findMany({
    where: { companyId },
    include: { services: true, products: true },
    orderBy: { startedAt: 'desc' },
    take: 2000,
  });
  return rows.map(attendanceRowToRecord);
}
