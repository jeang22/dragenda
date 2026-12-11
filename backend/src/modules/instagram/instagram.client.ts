/** Cliente mínimo da Instagram API with Instagram Login (Graph API v27). */
export const GRAPH_BASE = 'https://graph.instagram.com/v27.0';
const MAX_TEXT_BYTES = 1000;

export class InstagramApiError extends Error {
  status: number;
  code?: number;
  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = 'InstagramApiError';
    this.status = status;
    this.code = code;
  }
}

async function readJson(res: Response): Promise<any> {
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = body?.error ?? body;
    throw new InstagramApiError(String(err?.message || err?.error_message || `HTTP ${res.status}`), res.status, err?.code);
  }
  return body;
}

function appCredentials() {
  const appId = String(process.env.INSTAGRAM_APP_ID || '').trim();
  const secret = String(process.env.INSTAGRAM_APP_SECRET || '').trim();
  if (!appId || !secret) throw new Error('INSTAGRAM_APP_ID/INSTAGRAM_APP_SECRET ausentes.');
  return { appId, secret };
}

/** Divide o texto em pedaços de até `maxBytes` (UTF-8), preferindo quebrar em linha ou espaço. */
export function splitInstagramText(text: string, maxBytes = MAX_TEXT_BYTES): string[] {
  const chars = Array.from(String(text ?? ''));
  const parts: string[] = [];
  let i = 0;
  while (i < chars.length) {
    let size = 0;
    let end = i;
    while (end < chars.length && size + Buffer.byteLength(chars[end], 'utf8') <= maxBytes) {
      size += Buffer.byteLength(chars[end], 'utf8');
      end += 1;
    }
    if (end < chars.length) {
      let cut = end;
      while (cut > i && chars[cut - 1] !== '\n' && chars[cut - 1] !== ' ') cut -= 1;
      if (cut > i) end = cut;
    }
    parts.push(chars.slice(i, end).join(''));
    i = end;
  }
  return parts.length ? parts : [''];
}

export async function sendInstagramText(
  p: { igUserId: string; token: string; igsid: string; text: string; humanAgent?: boolean; onSent?: (messageId: string) => Promise<void> },
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  const ids: string[] = [];
  for (const chunk of splitInstagramText(p.text)) {
    const body: Record<string, unknown> = { recipient: { id: p.igsid }, message: { text: chunk } };
    if (p.humanAgent) body.tag = 'HUMAN_AGENT';
    const res = await fetchImpl(`${GRAPH_BASE}/${p.igUserId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${p.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await readJson(res);
    if (json?.message_id) {
      ids.push(String(json.message_id));
      // Registra já: o eco deste pedaço pode chegar antes do próximo POST terminar.
      await p.onSent?.(String(json.message_id));
    }
  }
  return ids;
}

export async function getInstagramProfile(
  p: { igsid: string; token: string },
  fetchImpl: typeof fetch = fetch
): Promise<{ name?: string; username?: string } | null> {
  try {
    const url = `${GRAPH_BASE}/${encodeURIComponent(p.igsid)}?fields=name,username&access_token=${encodeURIComponent(p.token)}`;
    const json = await readJson(await fetchImpl(url));
    return { name: json?.name || undefined, username: json?.username || undefined };
  } catch {
    return null;
  }
}

/** Conta profissional dona do token: id usado nos envios e @username. */
export async function getOwnInstagramAccount(token: string, fetchImpl: typeof fetch = fetch): Promise<{ igUserId: string; username: string | null }> {
  const json = await readJson(await fetchImpl(`${GRAPH_BASE}/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`));
  return { igUserId: String(json?.user_id || json?.id || ''), username: json?.username || null };
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ token: string; igUserId: string; expiresAt: Date }> {
  const { appId, secret } = appCredentials();
  const form = new URLSearchParams({
    client_id: appId,
    client_secret: secret,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code,
  });
  const short = await readJson(
    await fetchImpl('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    })
  );
  const first = Array.isArray(short?.data) ? short.data[0] : short;
  const shortToken = String(first?.access_token || '');
  if (!shortToken) throw new InstagramApiError('Token curto ausente na resposta.', 502);

  const qs = new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: secret, access_token: shortToken });
  const long = await readJson(await fetchImpl(`https://graph.instagram.com/access_token?${qs.toString()}`));
  return {
    token: String(long.access_token),
    igUserId: String(first?.user_id || ''),
    expiresAt: new Date(Date.now() + Number(long.expires_in || 0) * 1000),
  };
}

export async function refreshInstagramToken(token: string, fetchImpl: typeof fetch = fetch): Promise<{ token: string; expiresAt: Date }> {
  const qs = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token });
  const json = await readJson(await fetchImpl(`https://graph.instagram.com/refresh_access_token?${qs.toString()}`));
  return { token: String(json.access_token), expiresAt: new Date(Date.now() + Number(json.expires_in || 0) * 1000) };
}

export async function subscribeInstagramMessages(p: { igUserId: string; token: string }, fetchImpl: typeof fetch = fetch): Promise<void> {
  const qs = new URLSearchParams({ subscribed_fields: 'messages', access_token: p.token });
  await readJson(await fetchImpl(`${GRAPH_BASE}/${p.igUserId}/subscribed_apps?${qs.toString()}`, { method: 'POST' }));
}
