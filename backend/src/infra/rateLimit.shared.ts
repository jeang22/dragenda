import type { Response } from 'express';

export function sendRateLimitResponse(res: Response, message: any) {
  return res.status(429).json(message || { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' });
}
