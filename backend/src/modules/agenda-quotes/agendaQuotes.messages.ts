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

export function ownerSummary(q: AgendaQuote, link: string): string {
  const refs = quoteReferences(q).length;
  const notes = quoteNotes(q).map((n) => `• ${n.text}`).join('\n');
  return [
    '🎨 Novo pedido de orçamento no WhatsApp',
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
