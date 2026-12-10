import { normalizeText } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.intents';

/** "12cm", "12 cm", "7,5 centímetros" → cm inteiro. Datas e números soltos não contam. */
export function parseSizeCm(text: string): number | null {
  const m = String(text || '').toLowerCase().match(/(\d{1,3}(?:[.,]\d)?)\s*(cm|cent[ií]metros?)\b/);
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(',', '.')));
  return n >= 1 && n <= 200 ? n : null;
}

// Ordem importa: termos compostos antes dos simples ("antebraço" antes de "braço").
const BODY_PARTS: Array<[RegExp, string]> = [
  [/\bantebraco\b/, 'antebraço'], [/\bpanturrilha\b/, 'panturrilha'], [/\bclavicula\b/, 'clavícula'],
  [/\bcostela\b/, 'costela'], [/\bcostas\b/, 'costas'], [/\bombro\b/, 'ombro'], [/\bbraco\b/, 'braço'],
  [/\bpeito\b/, 'peito'], [/\bcoxa\b/, 'coxa'], [/\bperna\b/, 'perna'], [/\btornozelo\b/, 'tornozelo'],
  [/\bpunho\b/, 'punho'], [/\bmao\b/, 'mão'], [/\bdedo\b/, 'dedo'], [/\bpe\b/, 'pé'], [/\bnuca\b/, 'nuca'],
  [/\bpescoco\b/, 'pescoço'], [/\bbarriga\b/, 'barriga'], [/\bquadril\b/, 'quadril'], [/\bnadega\b/, 'nádega'],
  [/\bcanela\b/, 'canela'], [/\bjoelho\b/, 'joelho'],
];
const SIDES: Array<[RegExp, string]> = [
  [/\binterno\b|\bparte de dentro\b/, 'interno'], [/\bexterno\b|\bparte de fora\b/, 'externo'],
  [/\besquerd[oa]\b/, 'esquerdo'], [/\bdireit[oa]\b/, 'direito'],
];

export function parseBodyPart(text: string): string | null {
  const n = normalizeText(text);
  const part = BODY_PARTS.find(([re]) => re.test(n));
  if (!part) return null;
  const sides = SIDES.filter(([re]) => re.test(n)).map(([, label]) => label);
  return [part[1], ...sides].join(' ');
}

export function parseQuoteKind(text: string): 'flash' | 'custom' | null {
  const n = normalizeText(text);
  if (/^2\b|personaliz|exclusiv|minha ideia|criar|do zero|desenho meu|sob medida/.test(n)) return 'custom';
  if (/^1\b|\bflash\b|catalogo|pronto|da lista|dos desenhos/.test(n)) return 'flash';
  return null;
}

const REPLY_PATTERNS: Array<['accept' | 'negotiate' | 'decline', RegExp]> = [
  ['decline', /\bdesist|deixa pra la|nao tenho (mais )?interesse|nao vou fazer|^nao quero( mais| fazer)?$|^nao,? obrigad/],
  ['negotiate', /\bcaro\b|desconto|abaixa|negocia|parcel|faz por|consegue por|\bfaz \d/],
  ['accept', /^sim\b|\bbora\b|fechado|fechou|quero agendar|vamos marcar|pode marcar|aceito|combinado|^ok!*$/],
];

/** Resposta ao orçamento. Só decide com o número da opção ou uma frase clara de uma categoria só; ambíguo → null (repete as opções). */
export function parseQuoteReply(text: string): 'accept' | 'negotiate' | 'decline' | null {
  const n = normalizeText(text).replace(/[!?.,]+$/g, '').trim();
  const digit = n.match(/^([123])\D*$/);
  if (digit) return (['accept', 'negotiate', 'decline'] as const)[Number(digit[1]) - 1];
  const hits = REPLY_PATTERNS.filter(([, re]) => re.test(n)).map(([k]) => k);
  return hits.length === 1 ? hits[0] : null;
}

export function isRefsDone(text: string): boolean {
  const n = normalizeText(text);
  return /^(pronto|so isso|e isso|terminei|acabei|ok|nao tenho|sem referencia|nenhuma|depois mando)\b|^nao$/.test(n);
}
