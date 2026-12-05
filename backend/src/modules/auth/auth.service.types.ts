

export type AuthUser = {
  id?: string | number;
  name?: string | null;
  username?: string;
  email?: string;
  role: string;
  company?: string;
  module?: string;
  segment?: string;
};
export type RefreshSessionMeta = {
  ip?: string;
  userAgent?: string;
};
