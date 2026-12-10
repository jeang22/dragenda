/**
 * Persistência da sessão no navegador (localStorage).
 * Um único conjunto de chaves, já que o app atende apenas o Studio Time.
 */
const KEYS = {
  session: 'studiotime:session',
  token: 'studiotime:authToken',
  refreshToken: 'studiotime:authRefreshToken',
  user: 'studiotime:user',
} as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage indisponível (modo privado / quota): a sessão vale só para esta aba
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export const getAuthToken = () => read(KEYS.token);
export const setAuthToken = (token: string) => write(KEYS.token, String(token || ''));
export const clearAuthToken = () => remove(KEYS.token);

export const getAuthRefreshToken = () => read(KEYS.refreshToken);
export const setAuthRefreshToken = (token: string) => write(KEYS.refreshToken, String(token || ''));
export const clearAuthRefreshToken = () => remove(KEYS.refreshToken);

export const getAuthSessionRaw = () => read(KEYS.session);
export const setAuthSessionRaw = (rawJson: string) => write(KEYS.session, rawJson);
export const clearAuthSession = () => remove(KEYS.session);

export const getAuthUserRaw = () => read(KEYS.user);
export const setAuthUserRaw = (rawJson: string) => write(KEYS.user, rawJson);
export const clearAuthUser = () => remove(KEYS.user);
