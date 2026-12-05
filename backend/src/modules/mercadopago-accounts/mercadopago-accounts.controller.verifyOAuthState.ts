import { createHmac, timingSafeEqual } from 'crypto';

export const getOAuthStateSecret = () => {
  const secret = process.env.MP_OAUTH_STATE_SECRET || process.env.JWT_SECRET || process.env.SESSION_SECRET || '';
  if (!secret || secret.length < 16) {
    throw new Error('OAuth state secret not configured');
  }
  return secret;
};
export const signOAuthState = (payload: Record<string, unknown>) => {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = createHmac('sha256', getOAuthStateSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
};
export const verifyOAuthState = (state: string) => {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig) throw new Error('Invalid OAuth state');
  const expected = createHmac('sha256', getOAuthStateSecret()).update(body).digest('base64url');
  const sigBuffer = Buffer.from(sig);
  const expectedBuffer = Buffer.from(expected);
  if (sigBuffer.length !== expectedBuffer.length || !timingSafeEqual(sigBuffer, expectedBuffer)) {
    throw new Error('Invalid OAuth state signature');
  }
  const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  const iat = Number(parsed?.iat || 0);
  if (!Number.isFinite(iat) || Date.now() - iat > 10 * 60 * 1000) {
    throw new Error('OAuth state expired');
  }
  return parsed;
};
