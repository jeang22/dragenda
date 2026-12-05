import { Ctx } from './agendaQueue.service.types';

export const DEFAULT_DURATION_MIN = 30;
export const durationOf = (ctx: Ctx, serviceKey: string | null | undefined) =>
  Math.max(5, Math.round(Number(ctx.services.get(String(serviceKey || ''))?.durationMinutes) || DEFAULT_DURATION_MIN));
