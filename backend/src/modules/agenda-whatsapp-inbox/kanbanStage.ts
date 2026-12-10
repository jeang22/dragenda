export const STAGES = [
  'novo', 'coletando_dados', 'aguardando_orcamento', 'orcamento_enviado', 'negociando',
  'aguardando_sinal', 'agendado', 'em_andamento', 'concluido', 'perdido',
] as const;
export type Stage = (typeof STAGES)[number];

export const PRICE_MODE_SETTING_KEY = 'agenda_price_mode';
export type PriceMode = 'fixo' | 'orcamento' | 'misto';

export function resolvePriceMode(segment: unknown, setting: unknown): PriceMode {
  const s = String(segment || '').trim().toLowerCase();
  if (s === 'barbearia' || s === 'barber') return 'fixo';
  const mode = (setting as { mode?: unknown } | null)?.mode;
  if (mode === 'fixo' || mode === 'orcamento' || mode === 'misto') return mode;
  return s === 'tatuagem' ? 'misto' : 'fixo';
}

/** Etapa que os fatos posteriores à última mudança pedem; null = não mexer. */
export function stageFromEvents(input: {
  stage: string;
  stageChangedAt: Date;
  now: Date;
  /** Somente agendamentos confirmados do telefone. */
  bookings: Array<{ createdAt: Date; startsAt: Date }>;
  /** Fim dos atendimentos fechados do telefone. */
  closedAt: Date[];
}): { stage: Stage; at: Date } | null {
  const since = input.stageChangedAt.getTime();
  const events: Array<{ stage: Stage; at: Date }> = [];
  for (const b of input.bookings) {
    if (b.createdAt.getTime() > since) events.push({ stage: 'agendado', at: b.createdAt });
    // O agendamento nasce antes do pagamento e não tem updatedAt.
    else if (input.stage === 'aguardando_sinal' && b.startsAt > input.now) events.push({ stage: 'agendado', at: input.now });
  }
  for (const at of input.closedAt) if (at.getTime() > since) events.push({ stage: 'concluido', at });
  events.sort((a, b) => b.at.getTime() - a.at.getTime());
  return events[0] && events[0].stage !== input.stage ? events[0] : null;
}
