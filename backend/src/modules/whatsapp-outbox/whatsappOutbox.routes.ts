import type { Router } from 'express';
import { prisma } from '../../infra/prisma';
import { getCompanyIdFromAuth } from '../whatsapp/whatsapp.routes.shared';
import { maskPhoneForLog } from '../whatsapp/whatsapp.manager.maskJidForLog';
import { cancelOutboxMessage, getOutboxSettings, saveOutboxSettings, type OutboxStatus } from './whatsappOutbox.service';

const STATUSES: OutboxStatus[] = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'CANCELLED', 'EXPIRED'];

export function registerOutboxRoutes(router: Router) {
  router.get('/outbox', async (req, res, next) => {
    try {
      const companyId = getCompanyIdFromAuth(req);
      const [grouped, items] = await Promise.all([
        prisma.whatsAppOutboxMessage.groupBy({ by: ['status'], where: { companyId }, _count: { _all: true } }),
        prisma.whatsAppOutboxMessage.findMany({
          where: { companyId },
          orderBy: { createdAt: 'desc' },
          take: 100,
          select: { id: true, toPhone: true, kind: true, priority: true, status: true, lastError: true, notBefore: true, sentAt: true, createdAt: true },
        }),
      ]);
      const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<OutboxStatus, number>;
      for (const g of grouped) counts[g.status as OutboxStatus] = g._count._all;
      res.json({ success: true, counts, items: items.map((i) => ({ ...i, toPhone: maskPhoneForLog(i.toPhone) })) });
    } catch (e) {
      next(e);
    }
  });

  router.post('/outbox/:id/cancel', async (req, res, next) => {
    try {
      const companyId = getCompanyIdFromAuth(req);
      const ok = await cancelOutboxMessage(companyId, String(req.params.id || ''));
      if (!ok) return res.status(404).json({ success: false, message: 'Mensagem não encontrada ou já saiu da fila.' });
      res.json({ success: true });
    } catch (e) {
      next(e);
    }
  });

  router.get('/outbox/settings', async (req, res, next) => {
    try {
      res.json({ success: true, settings: await getOutboxSettings(getCompanyIdFromAuth(req)) });
    } catch (e) {
      next(e);
    }
  });

  router.put('/outbox/settings', async (req, res, next) => {
    try {
      res.json({ success: true, settings: await saveOutboxSettings(getCompanyIdFromAuth(req), req.body?.settings ?? req.body) });
    } catch (e) {
      next(e);
    }
  });
}
