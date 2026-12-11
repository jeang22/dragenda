import { prisma } from '../../infra/prisma';
import { endOfDayInAppTimeZone, startOfDayInAppTimeZone } from '../../config/timezone';

export type AttentionCounts = { conversations: number; quotes: number; deposits: number; toConfirm: number };

/** "Precisa de você hoje": o que está parado esperando o dono. */
export async function getAttentionCounts(companyId: string, now = new Date(), db = prisma): Promise<AttentionCounts> {
  const dayStart = startOfDayInAppTimeZone(now);
  const dayEnd = endOfDayInAppTimeZone(now);
  const [conversations, quotes, deposits, toConfirm] = await Promise.all([
    db.agendaWhatsAppConversation.count({ where: { companyId, status: 'handoff' } }),
    db.agendaQuote.count({ where: { companyId, status: { in: ['aguardando_orcamento', 'negociando'] } } }),
    db.agendaTotemBooking.count({ where: { companyId, status: { in: ['AWAITING_DEPOSIT', 'PENDING_PAYMENT'] }, startsAt: { gte: dayStart } } }),
    db.agendaTotemBooking.count({ where: { companyId, status: 'PENDING', startsAt: { gte: dayStart, lte: dayEnd } } }),
  ]);
  return { conversations, quotes, deposits, toConfirm };
}
