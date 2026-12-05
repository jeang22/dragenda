export type AgendaModules = {
  checkin: boolean;
  booking: boolean;
  review: boolean;
};

export function normalizeAgendaModules(raw: unknown): AgendaModules {
  const value = (raw ?? {}) as any;
  const hasAny =
    value &&
    typeof value === 'object' &&
    ['checkin', 'booking', 'review'].some((k) => typeof value?.[k] === 'boolean');

  if (!hasAny) {
    return { checkin: true, booking: true, review: true };
  }

  return {
    checkin: value.checkin === undefined ? true : Boolean(value.checkin),
    booking: value.booking === undefined ? true : Boolean(value.booking),
    review: value.review === undefined ? true : Boolean(value.review),
  };
}
