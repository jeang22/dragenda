import { appLogger } from '../../infra/logger';
import { signOAuthState, verifyOAuthState } from '../mercadopago-accounts/mercadopago-accounts.controller.verifyOAuthState';
import { notifyAdminWhatsAppText } from '../whatsapp/whatsappSessionHealth.service';
import { findCompanyIdByIgUserId, listAccountsExpiringBefore, saveInstagramAccount } from './instagram.account';
import { exchangeCodeForToken, getOwnInstagramAccount, refreshInstagramToken, subscribeInstagramMessages } from './instagram.client';

export const OAUTH_NONCE_COOKIE = 'ig_oauth_nonce';
const SCOPES = 'instagram_business_basic,instagram_business_manage_messages';
const REFRESH_AHEAD_MS = 10 * 24 * 3600_000;

/** Caminho interno do painel; recusa `//host` (redirecionamento aberto). */
function safeReturnTo(v: unknown): string | undefined {
  const s = typeof v === 'string' ? v : '';
  return /^\/(?![/\\])/.test(s) ? s : undefined;
}

export function instagramRedirectUri(): string {
  const explicit = String(process.env.INSTAGRAM_REDIRECT_URI || '').trim();
  if (explicit) return explicit;
  const base = String(process.env.MP_URL || 'http://localhost:5050').replace(/\/$/, '');
  return `${base}/api/instagram/callback`;
}

export function isInstagramConfigured(): boolean {
  return !!(String(process.env.INSTAGRAM_APP_ID || '').trim() && String(process.env.INSTAGRAM_APP_SECRET || '').trim());
}

/** `nonce` também vai num cookie httpOnly: o callback só aceita o state no mesmo navegador que pediu a conexão. */
export function buildInstagramAuthUrl(companyId: string, returnTo: string | undefined, nonce: string): string | null {
  if (!isInstagramConfigured()) return null;
  const params = new URLSearchParams({
    client_id: String(process.env.INSTAGRAM_APP_ID).trim(),
    redirect_uri: instagramRedirectUri(),
    response_type: 'code',
    scope: SCOPES,
    state: signOAuthState({ companyId, nonce, ...(safeReturnTo(returnTo) ? { returnTo } : {}) }),
  });
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
}

/** Callback do OAuth: troca o code, salva a conta (token cifrado) e liga o webhook de mensagens. */
export async function completeInstagramConnect(
  code: string,
  state: string,
  cookieNonce: string | undefined
): Promise<{ companyId: string; returnTo?: string }> {
  const parsed = verifyOAuthState(state);
  const companyId = String(parsed?.companyId || '');
  if (!companyId) throw new Error('Invalid OAuth state');
  if (!parsed?.nonce || !cookieNonce || String(parsed.nonce) !== cookieNonce) throw new Error('OAuth state from another session');
  const returnTo = safeReturnTo(parsed?.returnTo);

  const { token, expiresAt } = await exchangeCodeForToken(code, instagramRedirectUri());
  const own = await getOwnInstagramAccount(token);
  const holder = await findCompanyIdByIgUserId(own.igUserId);
  if (holder && holder !== companyId) throw new Error('Este Instagram já está conectado a outra empresa.');
  await saveInstagramAccount(companyId, { igUserId: own.igUserId, username: own.username, token, expiresAt: expiresAt.toISOString() });
  await subscribeInstagramMessages({ igUserId: own.igUserId, token });
  return returnTo ? { companyId, returnTo } : { companyId };
}

/** Renova tokens que vencem em até 10 dias. Devolve quantos foram renovados. */
export async function refreshExpiringInstagramTokensTick(now: Date = new Date()): Promise<number> {
  const due = await listAccountsExpiringBefore(new Date(now.getTime() + REFRESH_AHEAD_MS));
  let refreshed = 0;
  for (const { companyId, account } of due) {
    try {
      const r = await refreshInstagramToken(account.token);
      await saveInstagramAccount(companyId, { ...account, token: r.token, expiresAt: r.expiresAt.toISOString() });
      refreshed += 1;
    } catch (err) {
      appLogger.warn('[instagram] falha ao renovar token', { companyId, err: err instanceof Error ? err.message : String(err) });
      // shortcut: avisa a cada execução diária enquanto falhar; guardar "avisado em" se incomodar.
      await notifyAdminWhatsAppText(
        companyId,
        'O Instagram conectado ao Studio Time precisa ser reconectado (Configurações > Geral > Instagram). Sem isso o bot para de responder as DMs.'
      ).catch(() => undefined);
    }
  }
  return refreshed;
}
