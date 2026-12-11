import { describe, expect, it, vi } from 'vitest';
import {
  InstagramApiError,
  exchangeCodeForToken,
  sendInstagramText,
  splitInstagramText,
} from './instagram.client';

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

function fakeFetch(responses: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const r = responses.shift() ?? { body: {} };
    const status = r.status ?? 200;
    return new Response(JSON.stringify(r.body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

describe('splitInstagramText', () => {
  it('splits long text into chunks of at most 1000 bytes that join back', () => {
    const text = 'a'.repeat(2500);
    const parts = splitInstagramText(text);
    expect(parts).toHaveLength(3);
    for (const p of parts) expect(bytes(p)).toBeLessThanOrEqual(1000);
    expect(parts.join('')).toBe(text);
  });

  it('never breaks a multi-byte character', () => {
    const text = 'é'.repeat(600);
    const parts = splitInstagramText(text);
    for (const p of parts) {
      expect(bytes(p)).toBeLessThanOrEqual(1000);
      expect(Buffer.from(p, 'utf8').toString('utf8')).toBe(p);
      expect(p.includes('�')).toBe(false);
    }
    expect(parts.join('')).toBe(text);
  });

  it('prefers breaking at a newline or space', () => {
    const line = 'palavra '.repeat(100); // 800 bytes
    const parts = splitInstagramText(`${line}\n${line}`);
    expect(parts).toHaveLength(2);
    expect(parts[0].endsWith('\n') || parts[0].endsWith(' ')).toBe(true);
    expect(parts.join('')).toBe(`${line}\n${line}`);
  });

  it('keeps short text as one chunk', () => {
    expect(splitInstagramText('oi')).toEqual(['oi']);
  });
});

describe('sendInstagramText', () => {
  it('posts each chunk with bearer token and recipient', async () => {
    const { impl, calls } = fakeFetch([{ body: { message_id: 'm1' } }]);
    const ids = await sendInstagramText({ igUserId: 'IG1', token: 'T', igsid: 'U1', text: 'olá' }, impl);
    expect(ids).toEqual(['m1']);
    expect(calls[0].url).toBe('https://graph.instagram.com/v27.0/IG1/messages');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer T');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ recipient: { id: 'U1' }, message: { text: 'olá' } });
  });

  it('reports each chunk id as soon as it is sent, even if a later chunk fails', async () => {
    const { impl } = fakeFetch([{ body: { message_id: 'm1' } }, { status: 500, body: { error: { message: 'boom' } } }]);
    const seen: string[] = [];
    await expect(
      sendInstagramText({ igUserId: 'IG1', token: 'T', igsid: 'U1', text: 'a'.repeat(1500), onSent: async (id) => { seen.push(id); } }, impl)
    ).rejects.toThrow();
    expect(seen).toEqual(['m1']);
  });

  it('adds HUMAN_AGENT tag only for human-agent sends', async () => {
    const { impl, calls } = fakeFetch([{ body: { message_id: 'm1' } }]);
    await sendInstagramText({ igUserId: 'IG1', token: 'T', igsid: 'U1', text: 'oi', humanAgent: true }, impl);
    expect(JSON.parse(String(calls[0].init?.body)).tag).toBe('HUMAN_AGENT');
  });

  it('throws InstagramApiError on non-2xx', async () => {
    const { impl } = fakeFetch([{ status: 400, body: { error: { message: 'bad', code: 10 } } }]);
    await expect(sendInstagramText({ igUserId: 'IG1', token: 'T', igsid: 'U1', text: 'oi' }, impl)).rejects.toMatchObject({
      name: 'InstagramApiError',
      status: 400,
      code: 10,
    });
    expect(InstagramApiError).toBeDefined();
  });
});

describe('exchangeCodeForToken', () => {
  it('exchanges code for a short token then a long-lived one', async () => {
    process.env.INSTAGRAM_APP_ID = 'APP';
    process.env.INSTAGRAM_APP_SECRET = 'SECRET';
    const { impl, calls } = fakeFetch([
      { body: { data: [{ access_token: 'short', user_id: '999', permissions: 'x' }] } },
      { body: { access_token: 'long', token_type: 'bearer', expires_in: 5184000 } },
    ]);
    const before = Date.now();
    const r = await exchangeCodeForToken('CODE', 'https://app/cb', impl);
    expect(calls[0].url).toBe('https://api.instagram.com/oauth/access_token');
    expect(String(calls[0].init?.body)).toContain('code=CODE');
    expect(String(calls[0].init?.body)).toContain('grant_type=authorization_code');
    expect(calls[1].url).toContain('https://graph.instagram.com/access_token?');
    expect(calls[1].url).toContain('grant_type=ig_exchange_token');
    expect(calls[1].url).toContain('access_token=short');
    expect(r.token).toBe('long');
    expect(r.igUserId).toBe('999');
    expect(r.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 5184000 * 1000 - 1000);
  });
});
