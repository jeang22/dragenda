import type { Router } from 'express';
import { ensureAgendaCompany, SITE_KEY, UI_KEY, normalizeWorkingHours, SERVICES_KEY, buildServiceDurationMap } from './publicAgenda.catalog';
import { listBarberProfessionals, listBarberServices } from '../agenda-config/barberRelationalCatalog.service';
import { setPublicMustRevalidateCacheHeaders, ifNoneMatchHasEtag, buildWeakEtag, setNoStore } from './publicAgenda.http';
import { prisma } from '../../infra/prisma';
import { getServiceSettings } from '../agenda-queue/agendaQueue.service';
import { normalizeUi } from './publicAgenda.ui';
import { parseYYYYMMDD, normalizeDurationMinutes } from './publicAgenda.format';
import { makeDateInAppTimeZone, startOfDayInAppTimeZone, endOfDayInAppTimeZone } from '../../config/timezone';
import { toPublicProfessional } from './publicAgenda.professionals';
import { getCompanyPriceMode } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.quote';
import { bookingDurationMinutes } from '../agenda-bookings/agendaBookings.service.helpers';

export function registerCatalogRoutes(router: Router) {
// GET /api/public/agenda/:companyId/professionals
router.get('/agenda/:companyId/professionals', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const professionals = await listBarberProfessionals(companyId);
    const updatedAt: Date | null = null;
    const etag = null;
    setPublicMustRevalidateCacheHeaders(res, etag);
    if (etag && ifNoneMatchHasEtag(req.headers?.['if-none-match'], etag)) {
      return res.status(304).end();
    }

    res.json({
      success: true,
      companyId,
      professionals: professionals.filter((p) => p.active !== false).map(toPublicProfessional),
      updatedAt,
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/ui
router.get('/agenda/:companyId/ui', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const [siteRow, uiRow, company] = await Promise.all([
      prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
        select: { configValue: true, updatedAt: true },
      }),
      prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey: UI_KEY } },
        select: { configValue: true, updatedAt: true },
      }),
      prisma.company.findUnique({ where: { id: companyId }, select: { name: true, segment: true } }),
    ]);

    const updatedAtCandidates = [siteRow?.updatedAt, uiRow?.updatedAt].filter(Boolean) as Date[];
    const updatedAt = updatedAtCandidates.length ? new Date(Math.max(...updatedAtCandidates.map((d) => d.getTime()))) : null;
    const { mode: serviceMode } = await getServiceSettings(companyId);
    const etag = buildWeakEtag(['public-agenda', companyId, UI_KEY, SITE_KEY, updatedAt ? updatedAt.getTime() : 0, serviceMode]);
    setPublicMustRevalidateCacheHeaders(res, etag);
    if (etag && ifNoneMatchHasEtag(req.headers?.['if-none-match'], etag)) {
      return res.status(304).end();
    }

    const ui = normalizeUi(siteRow?.configValue ?? uiRow?.configValue, company?.name ?? null);
    res.json({ success: true, companyId, ui, profile: company?.segment ?? 'agenda', serviceMode, updatedAt });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/hours
router.get('/agenda/:companyId/hours', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true, updatedAt: true },
    });

    const updatedAt = row?.updatedAt ?? null;
    const etag = updatedAt ? buildWeakEtag(['public-agenda', companyId, SITE_KEY, 'workingHours', updatedAt.getTime()]) : null;
    setPublicMustRevalidateCacheHeaders(res, etag);
    if (etag && ifNoneMatchHasEtag(req.headers?.['if-none-match'], etag)) {
      return res.status(304).end();
    }

    const workingHours = normalizeWorkingHours((row?.configValue as any)?.workingHours);

    res.json({ success: true, companyId, workingHours, updatedAt });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/services
router.get('/agenda/:companyId/services', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const services = (await listBarberServices(companyId)).filter((s) => s.active !== false);
    const updatedAt: Date | null = null;
    const etag = null;
    setPublicMustRevalidateCacheHeaders(res, etag);
    if (etag && ifNoneMatchHasEtag(req.headers?.['if-none-match'], etag)) {
      return res.status(304).end();
    }

    res.json({
      success: true,
      companyId,
      services,
      priceMode: await getCompanyPriceMode(companyId),
      updatedAt,
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/bookings/busy?date=YYYY-MM-DD&professionalKey=...
router.get('/agenda/:companyId/bookings/busy', async (req, res, next) => {
  try {
    setNoStore(res);
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const dateStr = String(req.query.date || '').trim();
    const professionalKey = String(req.query.professionalKey || '').trim() || null;
    const parsed = parseYYYYMMDD(dateStr);
    if (!parsed) return res.status(400).json({ success: false, message: 'date inválido (YYYY-MM-DD).' });

    const day = makeDateInAppTimeZone({ year: parsed.year, month: parsed.month, day: parsed.day, hour: 12, minute: 0, second: 0 });
    const start = startOfDayInAppTimeZone(day);
    const end = endOfDayInAppTimeZone(day);

    const servicesRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SERVICES_KEY } },
      select: { configValue: true },
    });
    const durationMap = buildServiceDurationMap(servicesRow?.configValue);

    const where: any = {
      companyId,
      startsAt: { gte: start, lte: end },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
    };

    // If a professional is requested, include that professional and also bookings without professionalKey
    // (these are treated as blocking, because they are not assigned to a specific pro).
    if (professionalKey) {
      where.OR = [{ professionalKey }, { professionalKey: null }];
    }

    const rows = await prisma.agendaTotemBooking.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        startsAt: true,
        serviceKey: true,
        professionalKey: true,
        metadata: true,
      },
    });

    const busy = rows.map((b) => {
      const durationMinutes = bookingDurationMinutes(b, durationMap);
      const endsAt = new Date(b.startsAt.getTime() + durationMinutes * 60000);
      return {
        bookingId: b.id,
        startsAt: b.startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        serviceKey: b.serviceKey,
        professionalKey: b.professionalKey,
        durationMinutes,
      };
    });

    // Bloqueios do painel também ocupam o horário (o agendamento já os recusa; aqui o site para de oferecê-los).
    const blocksRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_blocks' } },
      select: { configValue: true },
    });
    for (const b of Array.isArray(blocksRow?.configValue) ? (blocksRow!.configValue as any[]) : []) {
      const bStart = new Date(String(b?.startsAt || ''));
      const bEnd = new Date(String(b?.endsAt || ''));
      if (Number.isNaN(bStart.getTime()) || Number.isNaN(bEnd.getTime()) || bEnd <= bStart) continue;
      if (!(bStart <= end && bEnd >= start)) continue;
      const bPro = b?.professionalKey != null ? String(b.professionalKey).trim() || null : null;
      if (bPro && bPro !== professionalKey) continue;
      busy.push({
        bookingId: `block:${String(b?.id || '')}`,
        startsAt: bStart.toISOString(),
        endsAt: bEnd.toISOString(),
        serviceKey: null,
        professionalKey: bPro,
        durationMinutes: Math.round((bEnd.getTime() - bStart.getTime()) / 60000),
      });
    }

    return res.json({
      success: true,
      date: dateStr,
      professionalKey,
      busy,
    });
  } catch (error) {
    next(error);
  }
});
}
