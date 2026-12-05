

import { prisma } from '../../infra/prisma';
import { JSON_KEYS, getJsonArray, normalizeProfessional, normalizeService, normalizeStockProduct, professionalToApi, serviceToApi, stockProductToApi, timeToDate, toNumber } from './barberRelationalCatalog.service.replaceStockMovements';
import { comparableNumber, movementToApi } from './barberRelationalCatalog.service.replaceStockMovements.part2';
import { addMismatch, compareById } from './barberRelationalCatalog.service.compareById';
import { canonicalTime } from './barberRelationalCatalog.service.shared';
export { listBarberServices, replaceBarberServices, listBarberProfessionals, replaceBarberProfessionals, listStockProducts, replaceStockProducts } from './barberRelationalCatalog.service.replaceStockMovements';
export { listStockMovements, replaceStockMovements } from './barberRelationalCatalog.service.replaceStockMovements.part2';

export async function getBarberDivergenceReport() {
  const companies = await prisma.company.findMany({ select: { id: true } });
  const out: Array<Record<string, any>> = [];
  for (const c of companies) {
    const [servicesJson, professionalsJson, productsJson, movementsJson, attendancesJson] = await Promise.all([
      getJsonArray(c.id, JSON_KEYS.services),
      getJsonArray(c.id, JSON_KEYS.professionals),
      getJsonArray(c.id, JSON_KEYS.stockProducts),
      getJsonArray(c.id, JSON_KEYS.stockMovements),
      getJsonArray(c.id, JSON_KEYS.attendances),
    ]);
    const [serviceRows, professionalRows, productRows, movementRows, attendanceRows] = await Promise.all([
      prisma.barberService.findMany({ where: { companyId: c.id } }),
      prisma.barberProfessional.findMany({
        where: { companyId: c.id },
        include: { schedules: { where: { active: true }, orderBy: [{ weekday: 'asc' }, { startsAt: 'asc' }] } },
      }),
      prisma.stockProduct.findMany({ where: { companyId: c.id } }),
      prisma.stockMovement.findMany({ where: { companyId: c.id }, include: { product: { select: { legacyId: true } } } }),
      prisma.agendaAttendance.findMany({ where: { companyId: c.id } }),
    ]);
    const services = serviceRows.map(serviceToApi);
    const professionals = professionalRows.map(professionalToApi);
    const products = productRows.map(stockProductToApi);
    const movements = movementRows.map(movementToApi);
    const attendances = attendanceRows.map((row) => ({
      id: row.legacyId || row.id,
      total: comparableNumber(row.total),
      status: row.status,
      bookingId: row.bookingId,
      professionalKey: row.professionalKey || '',
    }));

    for (const row of [
      { key: JSON_KEYS.services, jsonCount: servicesJson.length, relationalCount: services.length },
      { key: JSON_KEYS.professionals, jsonCount: professionalsJson.length, relationalCount: professionals.length },
      { key: JSON_KEYS.stockProducts, jsonCount: productsJson.length, relationalCount: products.length },
      { key: JSON_KEYS.stockMovements, jsonCount: movementsJson.length, relationalCount: movements.length },
      { key: JSON_KEYS.attendances, jsonCount: attendancesJson.length, relationalCount: attendances.length },
    ]) {
      out.push({ companyId: c.id, ...row, type: 'count', mismatch: row.jsonCount !== row.relationalCount });
    }

    compareById({
      out,
      companyId: c.id,
      key: JSON_KEYS.services,
      jsonRows: servicesJson.map(normalizeService).filter(Boolean).map((s: any) => serviceToApi({ ...s, legacyId: s.id })),
      relationalRows: services,
      fields: [
        { name: 'name', json: (r) => r.name, relational: (r) => r.name },
        { name: 'durationMinutes', json: (r) => Number(r.durationMinutes || 0), relational: (r) => Number(r.durationMinutes || 0) },
        { name: 'price', json: (r) => comparableNumber(r.price), relational: (r) => comparableNumber(r.price) },
        { name: 'active', json: (r) => r.active !== false, relational: (r) => r.active !== false },
      ],
    });

    compareById({
      out,
      companyId: c.id,
      key: JSON_KEYS.professionals,
      jsonRows: professionalsJson.map(normalizeProfessional).filter(Boolean).map((p: any) =>
        professionalToApi({
          ...p,
          legacyId: p.id,
          schedules: p.workingHours.map((w: any) => ({ weekday: w.weekday, startsAt: timeToDate(w.start), endsAt: timeToDate(w.end) })),
        })
      ),
      relationalRows: professionals,
      fields: [
        { name: 'name', json: (r) => r.name, relational: (r) => r.name },
        { name: 'active', json: (r) => r.active !== false, relational: (r) => r.active !== false },
        {
          name: 'professional_schedules',
          json: (r) => (r.workingHours || []).map((w: any) => `${w.weekday}:${canonicalTime(w.start)}-${canonicalTime(w.end)}`).sort(),
          relational: (r) => (r.workingHours || []).map((w: any) => `${w.weekday}:${canonicalTime(w.start)}-${canonicalTime(w.end)}`).sort(),
        },
      ],
    });

    compareById({
      out,
      companyId: c.id,
      key: JSON_KEYS.stockProducts,
      jsonRows: productsJson.map(normalizeStockProduct).filter(Boolean).map((p: any) => stockProductToApi({ ...p, legacyId: p.id })),
      relationalRows: products,
      fields: [
        { name: 'name', json: (r) => r.name, relational: (r) => r.name },
        { name: 'stockQuantity', json: (r) => comparableNumber(r.stockQuantity, 6), relational: (r) => comparableNumber(r.stockQuantity, 6) },
        { name: 'active', json: (r) => r.active !== false, relational: (r) => r.active !== false },
      ],
    });

    const jsonAttendanceTotal = comparableNumber(attendancesJson.reduce((sum, row: any) => sum + toNumber(row?.total, 0), 0));
    const relationalAttendanceTotal = comparableNumber(attendances.reduce((sum, row) => sum + toNumber(row.total, 0), 0));
    if (jsonAttendanceTotal !== relationalAttendanceTotal) {
      addMismatch(out, c.id, JSON_KEYS.attendances, 'attendance_total_sum', jsonAttendanceTotal, relationalAttendanceTotal);
    }

    const jsonMovementQuantity = comparableNumber(movementsJson.reduce((sum, row: any) => sum + toNumber(row?.quantity ?? row?.qty, 0), 0), 6);
    const relationalMovementQuantity = comparableNumber(movements.reduce((sum, row) => sum + toNumber(row.quantity, 0), 0), 6);
    if (jsonMovementQuantity !== relationalMovementQuantity) {
      addMismatch(out, c.id, JSON_KEYS.stockMovements, 'movement_quantity_sum', jsonMovementQuantity, relationalMovementQuantity);
    }
  }
  return out;
}
