

export type RateLimitScope =
  | 'auth_login'
  | 'auth_refresh'
  | 'auth_bootstrap'
  | 'auth_logout'
  | 'password_reset'
  | 'public_lookup'
  | 'public_write'
  | 'public_upload'
  | string;
export type ManagedRateLimitOptions = {
  scope: RateLimitScope;
  windowMs: number;
  max: number;
  message?: any;
};
export type ManagedRateLimitEntry = {
  ip: string;
  ipKey: string;
  scope: string;
  attempts: number;
  limit: number;
  remaining: number;
  blocked: boolean;
  route: string | null;
  method: string | null;
  userAgent: string | null;
  firstSeen: string | null;
  lastSeen: string | null;
  blockedAt: string | null;
  expiresAt: string | null;
  ttlMs: number | null;
};
