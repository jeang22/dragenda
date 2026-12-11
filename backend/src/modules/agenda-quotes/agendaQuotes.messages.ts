import type { AgendaQuote } from '@prisma/client';
import { quoteNotes, quoteReferences } from './agendaQuotes.service';

export const askKind = () =>
  'Legal! Você quer uma tatuagem do nosso catálogo (flash) ou um desenho personalizado?\n\n1️⃣ Flash / catálogo\n2️⃣ Personalizada';
export const askDescription = () =>
  'Me conta a sua ideia: o que você quer tatuar? Pode descrever o desenho, o estilo e os detalhes.';
export const askSize = () => 'Qual o tamanho aproximado, em centímetros? (ex: 10 cm)';
export const askBodyPart = () => 'Em qual parte do corpo? (ex: antebraço interno, costas, perna)';
export const askReferences = () =>
  'Tem imagens de referência? Pode mandar quantas quiser 📸\nQuando terminar, é só dizer *pronto* (ou *não tenho*).';
export const gotReference = () => 'Recebi a referência 👍 Pode mandar mais ou dizer *pronto*.';
export const askFirstTattoo = () => 'É a sua primeira tatuagem? (sim/não)';
export const sentToArtist = () =>
  'Perfeito! Passei seu pedido para o tatuador 🙌 Ele vai avaliar e eu te retorno aqui com o orçamento em breve.';
export const siteQuoteReceived = (name: string) =>
  `Oi, ${name.split(' ')[0]}! Recebemos seu pedido de orçamento pelo site 🙌 O tatuador vai avaliar e te mandamos o valor por aqui.`;
export const stillWithArtist = () =>
  'Seu pedido já está com o tatuador 🙂 Anotei sua mensagem e, assim que ele orçar, eu te aviso por aqui.';

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ');
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function ownerSummary(q: AgendaQuote, link: string, origin = 'no WhatsApp'): string {
  const refs = quoteReferences(q).length;
  const notes = quoteNotes(q).map((n) => `• ${n.text}`).join('\n');
  return [
    `🎨 Novo pedido de orçamento ${origin}`,
    q.customerName ? `Cliente: ${q.customerName}` : `Cliente: ${q.phoneNorm}`,
    q.description ? `Ideia: ${q.description}` : null,
    q.sizeCm ? `Tamanho: ${q.sizeCm} cm` : null,
    q.bodyPart ? `Local: ${q.bodyPart}` : null,
    q.firstTattoo != null ? `Primeira tattoo: ${q.firstTattoo ? 'sim' : 'não'}` : null,
    refs ? `Referências: ${refs} imagem(ns)` : 'Referências: nenhuma',
    notes ? `Observações:\n${notes}` : null,
    `Orçar no painel: ${link}`,
  ].filter(Boolean).join('\n');
}

export function quoteOffer(
  q: Pick<AgendaQuote, 'description' | 'totalPriceCents' | 'sessions' | 'sessionMinutes' | 'depositCents' | 'messageToCustomer'>,
  professionalLabel: string | null,
): string {
  const sessions = q.sessions || 1;
  const lines = [
    '💬 Seu orçamento chegou!',
    '',
    q.description ? `🎨 ${q.description}` : null,
    `💰 Valor total: ${formatBRL(q.totalPriceCents || 0)}`,
    `⏱️ ${sessions} ${sessions === 1 ? 'sessão' : 'sessões'} de ${formatDuration(q.sessionMinutes || 60)}`,
    professionalLabel ? `👤 Tatuador(a): ${professionalLabel}` : null,
    q.depositCents ? `📌 Sinal para reservar o horário: ${formatBRL(q.depositCents)} (abatido do valor)` : null,
    q.messageToCustomer ? `\n${q.messageToCustomer}` : null,
    '',
    'Como você quer seguir?',
    '1️⃣ Quero agendar',
    '2️⃣ Quero conversar sobre o valor',
    '3️⃣ Não quero',
  ];
  return lines.filter((l) => l !== null).join('\n');
}

export const quoteNegotiatingReply = () => 'Certo! Vou falar com o tatuador e já te retorno por aqui 🙂';
export const quoteDeclinedReply = () => 'Tudo bem! Obrigado pelo interesse 🙏 Se mudar de ideia, é só chamar.';
export const quoteReplyOptions = () => 'Me responde com o número:\n1️⃣ Quero agendar\n2️⃣ Quero conversar sobre o valor\n3️⃣ Não quero';

export function depositManualMessage(depositCents: number, pixKey: string, when: string): string {
  return [
    `Reservei ${when} pra você 🙌`,
    '',
    `Para confirmar, falta o sinal de ${formatBRL(depositCents)} (abatido do valor total).`,
    pixKey ? `🔑 Chave Pix: ${pixKey}` : 'O estúdio vai te passar os dados para o Pix.',
    '',
    'Depois de pagar, manda o comprovante aqui que o estúdio confere e confirma ✅',
  ].join('\n');
}

export function depositAutoMessage(depositCents: number, copyPaste: string, when: string): string {
  return [
    `Reservei ${when} pra você 🙌`,
    '',
    `Para confirmar, pague o sinal de ${formatBRL(depositCents)} pelo Pix copia e cola abaixo (abatido do valor total).`,
    'O horário fica guardado por 30 minutos; assim que o pagamento cair eu confirmo aqui ✅',
  ].join('\n') + `\n\n${copyPaste}`;
}

export const depositProofReceived = () =>
  'Recebi! 🙏 O estúdio vai conferir o sinal e eu te confirmo o horário por aqui.';

export const depositReleased = () =>
  'O horário que estava reservado foi liberado porque o sinal não foi confirmado. Quer escolher outro horário? É só me dizer o dia 😉';
