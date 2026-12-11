import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  saved: [] as Array<{ companyId: string; acc: any }>,
  subscribed: [] as any[],
  notified: [] as string[],
  expiring: [] as any[],
  refreshFails: false,
  owner: null as string | null,
}));

vi.mock('./instagram.account', () => ({
  saveInstagramAccount: async (companyId: string, acc: any) => { h.saved.push({ companyId, acc }); },
  listAccountsExpiringBefore: async () => h.expiring,
  findCompanyIdByIgUserId: async () => h.owner,
}));
vi.mock('./instagram.client', () => ({
  exchangeCodeForToken: async (code: string) => ({ token: `long-${code}`, igUserId: '999', expiresAt: new Date('2027-02-01T00:00:00.000Z') }),
  getOwnInstagramAccount: async () => ({ igUserId: '17841', username: 'studio_ink' }),
  subscribeInstagramMessages: async (p: any) => { h.subscribed.push(p); },
  refreshInstagramToken: async (token: string) => {
    if (h.refreshFails) throw new Error('expired');
    return { token: `${token}-new`, expiresAt: new Date('2027-04-01T00:00:00.000Z') };
  },
}));
vi.mock('../whatsapp/whatsappSessionHealth.service', () => ({ notifyAdminWhatsAppText: async (_c: string, msg: string) => { h.notified.push(msg); } }));

import { signOAuthState } from '../mercadopago-accounts/mercadopago-accounts.controller.verifyOAuthState';
import { buildInstagramAuthUrl, completeInstagramConnect, instagramRedirectUri, refreshExpiringInstagramTokensTick } from './instagram.connect';

describe('instagram connect', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'x'.repeat(32);
    process.env.INSTAGRAM_APP_ID = 'APP1';
    process.env.INSTAGRAM_APP_SECRET = 'SECRET';
    process.env.INSTAGRAM_REDIRECT_URI = 'https://studio.test/api/instagram/callback';
    h.saved.length = 0;
    h.subscribed.length = 0;
    h.notified.length = 0;
    h.expiring = [];
    h.refreshFails = false;
    h.owner = null;
  });

  it('builds the authorize URL with both scopes and a signed state', () => {
    const url = new URL(buildInstagramAuthUrl('c1', '/agenda/configuracoes', 'NONCE')!);
    expect(url.origin + url.pathname).toBe('https://www.instagram.com/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('APP1');
    expect(url.searchParams.get('redirect_uri')).toBe('https://studio.test/api/instagram/callback');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('instagram_business_basic,instagram_business_manage_messages');
    expect(url.searchParams.get('state')).toMatch(/\./);
  });

  it('returns null when the app is not configured', () => {
    delete process.env.INSTAGRAM_APP_ID;
    expect(buildInstagramAuthUrl('c1', undefined, 'NONCE')).toBeNull();
  });

  it('falls back to MP_URL for the redirect URI', () => {
    delete process.env.INSTAGRAM_REDIRECT_URI;
    process.env.MP_URL = 'https://app.example';
    expect(instagramRedirectUri()).toBe('https://app.example/api/instagram/callback');
  });

  it('rejects a tampered state', async () => {
    const state = signOAuthState({ companyId: 'c1', nonce: 'N1' });
    await expect(completeInstagramConnect('CODE', `${state}x`, 'N1')).rejects.toThrow();
    expect(h.saved).toHaveLength(0);
  });

  it('rejects a state opened in another browser session (nonce cookie mismatch or missing)', async () => {
    const state = signOAuthState({ companyId: 'c1', nonce: 'N1' });
    await expect(completeInstagramConnect('CODE', state, 'OTHER')).rejects.toThrow();
    await expect(completeInstagramConnect('CODE', state, undefined)).rejects.toThrow();
    expect(h.saved).toHaveLength(0);
  });

  it('refuses an Instagram account already connected to another company', async () => {
    h.owner = 'c2';
    const state = signOAuthState({ companyId: 'c1', nonce: 'N1' });
    await expect(completeInstagramConnect('CODE', state, 'N1')).rejects.toThrow(/outra empresa/);
    expect(h.saved).toHaveLength(0);
  });

  it('drops protocol-relative returnTo (open redirect)', async () => {
    const url = new URL(buildInstagramAuthUrl('c1', '//evil.com', 'N1')!);
    const state = url.searchParams.get('state')!;
    const r = await completeInstagramConnect('CODE', state, 'N1');
    expect(r).toEqual({ companyId: 'c1' });
  });

  it('exchanges the code, saves the account and subscribes to messages', async () => {
    const state = signOAuthState({ companyId: 'c1', returnTo: '/agenda/configuracoes', nonce: 'N1' });
    const r = await completeInstagramConnect('CODE', state, 'N1');
    expect(r).toEqual({ companyId: 'c1', returnTo: '/agenda/configuracoes' });
    expect(h.saved).toEqual([
      { companyId: 'c1', acc: { igUserId: '17841', username: 'studio_ink', token: 'long-CODE', expiresAt: '2027-02-01T00:00:00.000Z' } },
    ]);
    expect(h.subscribed).toEqual([{ igUserId: '17841', token: 'long-CODE' }]);
  });

  it('refreshes tokens expiring within 10 days and warns the owner on failure', async () => {
    const now = new Date('2027-01-28T00:00:00.000Z');
    h.expiring = [{ companyId: 'c1', account: { igUserId: '1', username: 'a', token: 'old', expiresAt: '2027-02-01T00:00:00.000Z' } }];
    expect(await refreshExpiringInstagramTokensTick(now)).toBe(1);
    expect(h.saved[0].acc.token).toBe('old-new');
    expect(h.saved[0].acc.expiresAt).toBe('2027-04-01T00:00:00.000Z');

    h.saved.length = 0;
    h.refreshFails = true;
    expect(await refreshExpiringInstagramTokensTick(now)).toBe(0);
    expect(h.saved).toHaveLength(0);
    expect(h.notified[0]).toContain('Instagram');
  });
});
