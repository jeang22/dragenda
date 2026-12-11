import { describe, expect, it } from 'vitest';
import { getAttentionCounts } from './attention.service';

function fakeDb(rows: { convos: any[]; quotes: any[]; bookings: any[] }) {
  const match = (row: any, where: any): boolean => Object.entries(where).every(([k, cond]: [string, any]) => {
    const v = row[k];
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('in' in cond && !cond.in.includes(v)) return false;
      if ('gte' in cond && !(v >= cond.gte)) return false;
      if ('lte' in cond && !(v <= cond.lte)) return false;
      return true;
    }
    return v === cond;
  });
  const model = (list: any[]) => ({ count: async ({ where }: any) => list.filter((r) => match(r, where)).length });
  return { agendaWhatsAppConversation: model(rows.convos), agendaQuote: model(rows.quotes), agendaTotemBooking: model(rows.bookings) } as any;
}

describe('getAttentionCounts', () => {
  it('conta só o que precisa do dono hoje', async () => {
    const now = new Date('2026-12-11T13:00:00Z'); // 10h em Fortaleza/SP
    const today = new Date('2026-12-11T18:00:00Z');
    const tomorrow = new Date('2026-12-12T15:00:00Z');
    const yesterday = new Date('2026-12-10T15:00:00Z');
    const db = fakeDb({
      convos: [
        { companyId: 'c1', status: 'handoff' },
        { companyId: 'c1', status: 'open' },
        { companyId: 'c2', status: 'handoff' },
      ],
      quotes: [
        { companyId: 'c1', status: 'aguardando_orcamento' },
        { companyId: 'c1', status: 'negociando' },
        { companyId: 'c1', status: 'enviado' },
      ],
      bookings: [
        { companyId: 'c1', status: 'AWAITING_DEPOSIT', startsAt: tomorrow },
        { companyId: 'c1', status: 'PENDING_PAYMENT', startsAt: today },
        { companyId: 'c1', status: 'AWAITING_DEPOSIT', startsAt: yesterday },
        { companyId: 'c1', status: 'PENDING', startsAt: today },
        { companyId: 'c1', status: 'PENDING', startsAt: tomorrow },
        { companyId: 'c1', status: 'CONFIRMED', startsAt: today },
      ],
    });
    expect(await getAttentionCounts('c1', now, db)).toEqual({ conversations: 1, quotes: 2, deposits: 2, toConfirm: 1 });
  });
});
