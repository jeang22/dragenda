// Levantamento do bot do WhatsApp (spec 5.7): onde o bot erra ou desiste, com exemplos reais.
// Só leitura. Telefones saem mascarados.
// Uso (no servidor, dentro de backend/):
//   npx tsx scripts/whatsapp-bot-survey.ts            # últimos 30 dias
//   npx tsx scripts/whatsapp-bot-survey.ts --days 60
//   npx tsx scripts/whatsapp-bot-survey.ts --selftest
import assert from 'node:assert/strict';

type Msg = { direction: string; source: string; text: string; createdAt: Date };
export type Signal = 'nao_entendeu' | 'repetiu_resposta' | 'passou_para_humano' | 'cliente_sem_resposta' | 'desistiu_sem_agendar';

export const SIGNAL_LABEL: Record<Signal, string> = {
  nao_entendeu: 'Bot respondeu "não entendi"',
  repetiu_resposta: 'Bot mandou a mesma resposta 2+ vezes seguidas',
  passou_para_humano: 'Conversa foi para atendente humano',
  cliente_sem_resposta: 'Última mensagem do cliente ficou sem resposta (10+ min)',
  desistiu_sem_agendar: 'Cliente mandou 3+ mensagens e não agendou em 24h',
};

/** Sinais de falha de uma conversa (mensagens em ordem de envio). */
export function classifyConversation(input: { status: string; messages: Msg[]; bookedWithin24h: boolean; now: Date }): Signal[] {
  const out = new Set<Signal>();
  const bot = input.messages.filter((m) => m.direction === 'out' && m.source === 'bot');
  if (bot.some((m) => /n[aã]o entendi|n[aã]o consegui entender/i.test(m.text))) out.add('nao_entendeu');
  for (let i = 1; i < bot.length; i++) if (bot[i].text.trim() && bot[i].text.trim() === bot[i - 1].text.trim()) out.add('repetiu_resposta');
  if (input.status === 'handoff' || input.messages.some((m) => m.source === 'human')) out.add('passou_para_humano');
  const last = input.messages[input.messages.length - 1];
  if (last && last.direction === 'in' && input.now.getTime() - last.createdAt.getTime() > 10 * 60 * 1000) out.add('cliente_sem_resposta');
  if (input.messages.filter((m) => m.direction === 'in').length >= 3 && !input.bookedWithin24h) out.add('desistiu_sem_agendar');
  return [...out];
}

const mask = (phone: string) => phone.replace(/\d(?=\d{4})/g, '•');

function selftest() {
  const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 10, min));
  const now = t(60);
  const m = (direction: string, source: string, text: string, min: number): Msg => ({ direction, source, text, createdAt: t(min) });
  assert.deepEqual(
    classifyConversation({ status: 'open', bookedWithin24h: true, now, messages: [m('in', 'customer', 'oi', 0), m('out', 'bot', 'Olá!', 1)] }),
    [],
  );
  assert.deepEqual(
    classifyConversation({
      status: 'open',
      bookedWithin24h: false,
      now,
      messages: [m('in', 'customer', 'quero dia 31', 0), m('out', 'bot', 'Não entendi a data.', 1), m('in', 'customer', '31', 2), m('out', 'bot', 'Não entendi a data.', 3), m('in', 'customer', '???', 4)],
    }).sort(),
    ['cliente_sem_resposta', 'desistiu_sem_agendar', 'nao_entendeu', 'repetiu_resposta'],
  );
  assert.deepEqual(classifyConversation({ status: 'handoff', bookedWithin24h: true, now, messages: [m('in', 'customer', 'oi', 59)] }), ['passou_para_humano']);
  assert.equal(mask('5511999998888'), '•••••••••8888');
  console.log('selftest ok');
}

async function main() {
  const { prisma } = await import('../src/infra/prisma');
  const daysArg = process.argv.indexOf('--days');
  const days = daysArg > 0 ? Math.max(1, Number(process.argv[daysArg + 1]) || 30) : 30;
  const now = new Date();
  const since = new Date(now.getTime() - days * 86400000);
  const convs = await prisma.agendaWhatsAppConversation.findMany({
    where: { lastMessageAt: { gte: since } },
    select: { id: true, companyId: true, phone: true, phoneNorm: true, status: true, messages: { orderBy: { createdAt: 'asc' }, select: { direction: true, source: true, text: true, createdAt: true } } },
  });
  const counts = new Map<Signal, number>();
  const examples = new Map<Signal, string[]>();
  for (const c of convs) {
    if (!c.messages.some((m) => m.source === 'bot')) continue;
    const firstIn = c.messages.find((m) => m.direction === 'in')?.createdAt ?? c.messages[0]?.createdAt ?? now;
    const tail = String(c.phoneNorm || c.phone || '').replace(/\D/g, '').slice(-8);
    const booked = tail
      ? (await prisma.agendaTotemBooking.count({ where: { companyId: c.companyId, phone: { endsWith: tail }, createdAt: { gte: firstIn, lte: new Date(firstIn.getTime() + 86400000) } } })) > 0
      : false;
    for (const s of classifyConversation({ status: c.status, messages: c.messages, bookedWithin24h: booked, now })) {
      counts.set(s, (counts.get(s) || 0) + 1);
      const list = examples.get(s) || [];
      if (list.length < 3) {
        const transcript = c.messages.slice(-8).map((m) => `    ${m.direction === 'in' ? 'cliente' : m.source}: ${m.text.replace(/\s+/g, ' ').slice(0, 160)}`);
        list.push([`  [${c.companyId}] ${mask(String(c.phone))}`, ...transcript].join('\n'));
        examples.set(s, list);
      }
    }
  }
  const withBot = convs.filter((c) => c.messages.some((m) => m.source === 'bot')).length;
  console.log(`Conversas com bot nos últimos ${days} dias: ${withBot} (de ${convs.length})\n`);
  for (const [s, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`${SIGNAL_LABEL[s]}: ${n} (${withBot ? Math.round((n / withBot) * 100) : 0}%)`);
    for (const e of examples.get(s) || []) console.log(e + '\n');
  }
  await prisma.$disconnect();
}

if (process.argv.includes('--selftest')) selftest();
else main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
