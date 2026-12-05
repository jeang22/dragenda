import { Request, Response } from 'express';

export const ACCESS_COOKIE = 'via_access';
export const REFRESH_COOKIE = 'via_refresh';
export function wantsCookieSession(req: Request) {
  return String(req.get('x-auth-transport') || '').trim().toLowerCase() === 'cookie';
}
export function getCookieOptions(req: Request, maxAgeMs: number) {
  const forwardedProto = String(req.get('x-forwarded-proto') || '').toLowerCase();
  const secure =
    req.secure ||
    forwardedProto === 'https' ||
    String(process.env.NODE_ENV || '').toLowerCase() === 'production';

  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/api',
    maxAge: maxAgeMs,
  };
}
export function setAuthCookies(req: Request, res: Response, result: { token?: string; refreshToken?: string }) {
  if (result.token) {
    res.cookie(ACCESS_COOKIE, result.token, getCookieOptions(req, 12 * 60 * 60 * 1000));
  }
  if (result.refreshToken) {
    res.cookie(REFRESH_COOKIE, result.refreshToken, getCookieOptions(req, 365 * 24 * 60 * 60 * 1000));
  }
}
export function clearAuthCookies(req: Request, res: Response) {
  const options = getCookieOptions(req, 0);
  res.clearCookie(ACCESS_COOKIE, options);
  res.clearCookie(REFRESH_COOKIE, options);
}
export function compactObject<T extends Record<string, any>>(value: T): Partial<T> {
  const next: Record<string, any> = {};
  Object.entries(value || {}).forEach(([key, entry]) => {
    if (entry === undefined || entry === null || entry === '') return;
    if (entry === false) return;
    next[key] = entry;
  });
  return next as Partial<T>;
}
export function compactLoginUser(user: any) {
  const email = String(user?.email || '').trim();
  const username = String(user?.username || '').trim();
  const name = String(user?.name || '').trim();
  const compact: Record<string, any> = {
    id: user?.id,
    name: name || undefined,
    email: email || undefined,
    username: username && username !== email ? username : undefined,
    role: user?.role,
    company: user?.company || user?.companyId || user?.company_id,
    module: user?.module,
    // O perfil (agenda | barbearia | studio) é o segmento da empresa.
    segment: user?.segment,
  };


  return compactObject(compact);
}
export function compactCookieLoginUser(user: any) {
  const email = String(user?.email || '').trim();
  const username = String(user?.username || '').trim();
  const name = String(user?.name || '').trim();
  const compact: Record<string, any> = {
    id: user?.id,
    name: name || undefined,
    email: email || undefined,
    username: username && username !== email ? username : email || undefined,
    role: user?.role,
    company: user?.company || user?.companyId || user?.company_id,
    module: user?.module,
    segment: user?.segment,
    via_module_auth: user?.via_module_auth === true ? true : undefined,
  };


  return compactObject(compact);
}
export function compactLoginResult(result: any) {
  return compactObject({
    token: result?.token,
    refreshToken: result?.refreshToken,
    refreshTokenExpiresAt: result?.refreshTokenExpiresAt,
    user: compactLoginUser(result?.user || {}),
    force_password_change: result?.force_password_change === true ? true : undefined,
  });
}
export function compactCookieLoginResult(result: any) {
  return compactObject({
    user: compactCookieLoginUser(result?.user || {}),
    force_password_change: result?.force_password_change === true ? true : undefined,
  });
}
export function sendLoginResult(req: Request, res: Response, result: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  if (wantsCookieSession(req)) {
    setAuthCookies(req, res, result);
    return res.json({ success: true, ...compactCookieLoginResult(result) });
  }

  return res.json({ success: true, ...compactLoginResult(result) });
}
