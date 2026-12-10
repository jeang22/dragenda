import type { Stage } from '../agenda-whatsapp-inbox/kanbanStage';

export const QUOTE_STATUSES = [
  'coletando', 'aguardando_orcamento', 'enviado', 'negociando', 'aceito',
  'aguardando_sinal', 'agendado', 'recusado', 'cancelado',
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

const CLOSED: QuoteStatus[] = ['agendado', 'recusado', 'cancelado'];
export const OPEN_STATUSES: QuoteStatus[] = QUOTE_STATUSES.filter((s) => !CLOSED.includes(s));

/** Reenvio só sem horário marcado; com horário, o dono cancela o agendamento (o orçamento volta a aceito). */
export function canResendQuote(status: string): boolean {
  return status === 'aguardando_orcamento' || status === 'enviado' || status === 'negociando' || status === 'aceito';
}

const STAGE_BY_STATUS: Record<QuoteStatus, Stage> = {
  coletando: 'coletando_dados',
  aguardando_orcamento: 'aguardando_orcamento',
  enviado: 'orcamento_enviado',
  negociando: 'negociando',
  aceito: 'orcamento_enviado',
  aguardando_sinal: 'aguardando_sinal',
  agendado: 'agendado',
  recusado: 'perdido',
  cancelado: 'perdido',
};

export function stageForQuoteStatus(status: string): Stage {
  return STAGE_BY_STATUS[status as QuoteStatus] ?? 'novo';
}
