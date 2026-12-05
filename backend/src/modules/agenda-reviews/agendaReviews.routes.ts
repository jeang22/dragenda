import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../infra/prisma';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';

const router = Router();

function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
}

async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  const segment = String(company.segment || '').trim().toLowerCase();
  if (!isAgendaOrAvaliacaoSegment(segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}

async function getSettingValue(companyId: string, key: string): Promise<any> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: key } },
    select: { configValue: true },
  });
  return row?.configValue;
}

function buildIdNameMap(list: any[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of list) {
    const id = String(item?.id || item?.key || '').trim();
    const name = String(item?.name || item?.nome || '').trim();
    if (id && name) map.set(id, name);
  }
  return map;
}

function asNumber(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeString(v: any) {
  const s = String(v ?? '').trim();
  return s || null;
}

router.use(authenticateToken);

const dashboardQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional().default(30),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

// GET /api/agenda/reviews/dashboard
router.get('/reviews/dashboard', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const query = dashboardQuerySchema.parse(req.query ?? {});

    const since = new Date(Date.now() - query.days * 24 * 60 * 60 * 1000);

    const [servicesRaw, professionalsRaw] = await Promise.all([
      getSettingValue(companyId, 'agenda_services'),
      getSettingValue(companyId, 'agenda_professionals'),
    ]);

    const serviceNameById = buildIdNameMap(Array.isArray(servicesRaw) ? servicesRaw : []);
    const professionalNameById = buildIdNameMap(Array.isArray(professionalsRaw) ? professionalsRaw : []);

    const whereRange: any = { companyId, createdAt: { gte: since } };

    const [total, redirectedToGoogle, critical, avgAgg, distAgg, recentRows] = await Promise.all([
      prisma.agendaTotemReview.count({ where: whereRange }),
      prisma.agendaTotemReview.count({ where: { ...whereRange, redirectedToGoogle: true } }),
      prisma.agendaTotemReview.count({ where: { ...whereRange, rating: { lte: 2 } } }),
      prisma.agendaTotemReview.aggregate({ where: whereRange, _avg: { rating: true } }),
      prisma.agendaTotemReview.groupBy({ where: whereRange, by: ['rating'], _count: { _all: true } }),
      prisma.agendaTotemReview.findMany({
        where: whereRange,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        select: {
          id: true,
          rating: true,
          comment: true,
          redirectedToGoogle: true,
          createdAt: true,
          serviceKey: true,
          professionalKey: true,
          metadata: true,
        },
      }),
    ]);

    const avgRating = avgAgg?._avg?.rating != null ? Number(avgAgg._avg.rating) : null;

    const distCount: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const row of distAgg) {
      const rating = asNumber((row as any).rating, 0);
      if (rating >= 1 && rating <= 5) distCount[String(rating)] = Number((row as any)?._count?._all ?? 0);
    }

    const distributionPercent: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    const totalForDist = Object.values(distCount).reduce((a, b) => a + b, 0);
    if (totalForDist > 0) {
      for (const k of Object.keys(distributionPercent)) {
        distributionPercent[k] = Math.round((distCount[k] / totalForDist) * 100);
      }
      // Ajuste para garantir soma = 100 quando há dados
      const sum = Object.values(distributionPercent).reduce((a, b) => a + b, 0);
      if (sum !== 100) {
        const bestKey = (Object.keys(distCount) as Array<keyof typeof distCount>).reduce((best, key) =>
          distCount[key] > distCount[best] ? key : best
        , '5');
        distributionPercent[bestKey] = Math.max(0, distributionPercent[bestKey] + (100 - sum));
      }
    }

    // Insight: melhor conversão para Google por profissional
    const profAgg = await prisma.agendaTotemReview.groupBy({
      where: { ...whereRange, professionalKey: { not: null } },
      by: ['professionalKey', 'redirectedToGoogle'],
      _count: { _all: true },
    });

    const totalsByProf = new Map<string, { total: number; google: number }>();
    for (const row of profAgg) {
      const profId = String((row as any).professionalKey || '').trim();
      if (!profId) continue;
      const current = totalsByProf.get(profId) || { total: 0, google: 0 };
      const c = Number((row as any)?._count?._all ?? 0);
      current.total += c;
      if ((row as any).redirectedToGoogle) current.google += c;
      totalsByProf.set(profId, current);
    }

    let insight: null | {
      professionalId: string;
      professionalName: string | null;
      conversionPercent: number;
      totalReviews: number;
      redirectedToGoogle: number;
    } = null;

    for (const [professionalId, counts] of totalsByProf.entries()) {
      if (counts.total < 3) continue; // evita ruído com poucas amostras
      const conversion = counts.total > 0 ? Math.round((counts.google / counts.total) * 100) : 0;
      if (!insight || conversion > insight.conversionPercent) {
        insight = {
          professionalId,
          professionalName: professionalNameById.get(professionalId) || null,
          conversionPercent: conversion,
          totalReviews: counts.total,
          redirectedToGoogle: counts.google,
        };
      }
    }

    const recent = recentRows.map((r) => {
      const identityName = safeString((r.metadata as any)?.identity?.name);
      return {
        id: r.id,
        customerName: identityName,
        rating: r.rating,
        comment: r.comment,
        isGoogle: Boolean(r.redirectedToGoogle),
        createdAt: r.createdAt.toISOString(),
        serviceId: r.serviceKey,
        serviceName: r.serviceKey ? serviceNameById.get(String(r.serviceKey)) || null : null,
        professionalId: r.professionalKey,
        professionalName: r.professionalKey ? professionalNameById.get(String(r.professionalKey)) || null : null,
      };
    });

    return res.json({
      success: true,
      rangeDays: query.days,
      stats: {
        avgRating,
        total,
        redirectedToGoogle,
        critical,
      },
      distributionPercent: {
        5: distributionPercent['5'],
        4: distributionPercent['4'],
        3: distributionPercent['3'],
        2: distributionPercent['2'],
        1: distributionPercent['1'],
      },
      recent,
      insight,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
