import { Request } from 'express';
import { issueRefreshTokenForAccessToken } from './auth.service';

export function isValidEmail(value: unknown) {
  const email = String(value || '').trim();
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
export async function withRefreshSession<T extends { token?: string }>(req: Request, result: T): Promise<T> {
  const token = String(result?.token || '').trim();
  if (!token) return result;
  const refresh = await issueRefreshTokenForAccessToken(token, {
    ip: String(req.ip || ''),
    userAgent: String(req.get('user-agent') || ''),
  });
  return { ...result, ...refresh };
}
