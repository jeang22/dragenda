# Instagram DM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Studios answer Instagram DMs through Studio Time with the same bot, inbox, kanban and tattoo-quote flow they have on WhatsApp.

**Architecture:** An Instagram contact is the string `ig:<IGSID>` wherever the code uses the WhatsApp phone as the contact key (conversation, agent state, quote, opt-out). A webhook feeds DMs into the existing `dispatchWhatsAppInboundMessage`; one `sendToContact` routes outgoing text by prefix (Instagram Graph API vs. Baileys). Before confirming a booking, the bot asks an Instagram contact for a WhatsApp number, which the booking uses for reminders and Pix.

**Tech Stack:** Express, Prisma 7 / Postgres, zod, vitest, React/Vite, global `fetch` (Node 20) for the Graph API.

**Spec:** `docs/superpowers/specs/2026-12-11-instagram-dm-design.md`

## Global Constraints

- Graph API base `https://graph.instagram.com/v27.0`; OAuth `https://www.instagram.com/oauth/authorize`, code exchange `POST https://api.instagram.com/oauth/access_token` (form: client_id, client_secret, grant_type=authorization_code, redirect_uri, code → `{data:[{access_token,user_id,permissions}]}`), long-lived `GET https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret&access_token`, refresh `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token` (token ≥24h old; returns `{access_token, expires_in}`).
- Scopes: `instagram_business_basic,instagram_business_manage_messages`.
- Send: `POST /{igUserId}/messages`, header `Authorization: Bearer <token>`, body `{recipient:{id}, message:{text}}`; text ≤ 1000 UTF-8 bytes. Human-agent replies add `tag: 'HUMAN_AGENT'`.
- Subscribe: `POST /{igUserId}/subscribed_apps?subscribed_fields=messages&access_token=<token>`.
- Profile: `GET /{IGSID}?fields=name,username&access_token=<token>`.
- Webhook payload: `{object:'instagram', entry:[{id:<igUserId>, messaging:[{sender:{id}, recipient:{id}, timestamp, message:{mid, text?, attachments?:[{type, payload:{url}}], is_echo?, is_deleted?, is_unsupported?}}]}]}`; signature header `X-Hub-Signature-256: sha256=<hex HMAC-SHA256(rawBody, INSTAGRAM_APP_SECRET)>`.
- Env (never committed): `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`. Redirect URI = `${resolveBaseUrl()}/api/instagram/callback`.
- Studio token stored only through `sealSecret` / `openSecret` (`backend/src/infra/secretBox.ts`), in `company_settings` key `instagram_account`.
- Windows: free reply until 24h after the customer's last message; `HUMAN_AGENT` tag up to 7 days, only for human sends (inbox, quote offer). Past that: refuse with HTTP 409 and the message `Fora da janela do Instagram: o cliente precisa mandar mensagem primeiro.`
- Ask-for-phone copy (exact): `Antes de confirmar: qual seu WhatsApp com DDD? É por lá que mando a confirmação e o lembrete.` Invalid answer: `Não entendi o número. Me manda seu WhatsApp com DDD, só os números (ex.: 11987654321).`
- Run backend tests: `powershell.exe -NoProfile -Command "cd S:/DR/DRAgenda/backend; npx vitest run src"`. Frontend: `npm run build` in `frontend/`.

## Review Focus

1. Echo loop: every message we send through the API comes back as an `is_echo` webhook. It must not reach the bot and must not appear twice in the inbox; only echoes we did not send (the studio typing in the Instagram app) are logged as `human`.
2. An `ig:` key reaching a WhatsApp-only path (Baileys send, reminders, review link, inactive-no-booking tick, CRM by phone) must be skipped, never sent as digits.
3. Bot replies longer than 1000 bytes (quote offer, service lists) are split, in order, without breaking a multi-byte character.
4. Same webhook delivered twice (Meta retries) processes once (dedupe on `mid`).
5. Signature check uses the raw body bytes; a body re-serialized from JSON fails verification.

---

### Task 1: Contact key and conversation channel

**Files:**
- Create: `backend/src/modules/channels/contactKey.ts`, `backend/src/modules/channels/contactKey.test.ts`
- Create: `backend/prisma/migrations/20261211120000_conversation_channel/migration.sql`
- Modify: `backend/prisma/schema.prisma` (`AgendaWhatsAppConversation`: `channel String @default("whatsapp")`)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.data.ts` (`normalizePhone`, `buildPhoneCandidates`)
- Modify: `backend/src/modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.service.ts` (every `digitsOnly(params.phone)` → `contactKeyOrDigits`; create sets `channel`)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.service.ts` (its phone normalization keeps `ig:`)

**Interfaces:**
- Produces: `INSTAGRAM_PREFIX = 'ig:'`; `isInstagramKey(key: unknown): boolean`; `instagramKey(igsid: string): string`; `igsidFromKey(key: string): string | null`; `contactKeyOrDigits(raw: unknown): string` (returns `ig:` keys trimmed and unchanged, otherwise digits only); `channelOfKey(key: string): 'whatsapp' | 'instagram'`.

- [ ] **Step 1: Write the failing tests** in `contactKey.test.ts`: `instagramKey('178')==='ig:178'`; `igsidFromKey('ig:178')==='178'`, `igsidFromKey('5511999')===null`; `contactKeyOrDigits('ig:178')==='ig:178'`, `contactKeyOrDigits('+55 (11) 9999-0000')==='551199990000'`; `channelOfKey('ig:1')==='instagram'`. Add to the same file: `normalizePhone('ig:178')==='ig:178'` and `buildPhoneCandidates('ig:178')` equals `[]` (import from `agendaWhatsAppAgent.data`).
- [ ] **Step 2: Run** `npx vitest run src/modules/channels` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `contactKey.ts`; make `normalizePhone` and `buildPhoneCandidates` return early for `ig:`; switch inbox service and quotes service normalization to `contactKeyOrDigits`; inbox `create` sets `channel: channelOfKey(phone)`. Add the column with migration SQL `ALTER TABLE "AgendaWhatsAppConversation" ADD COLUMN "channel" TEXT NOT NULL DEFAULT 'whatsapp';` and run `npx prisma generate`.
- [ ] **Step 4: Run** the channels tests and the whole backend suite — Expected: PASS, no regressions.
- [ ] **Step 5: Audit** WhatsApp-only senders that take a conversation/state phone (`agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick.ts`, `agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp*.ts`, `agenda-crm/agendaCrm.ts`, `whatsapp-outbox/whatsappOutbox.service.ts`): each skips `isInstagramKey`. One test: the outbox enqueue (or its lowest shared send function) with an `ig:` key does not call `whatsappManager.sendText`.
- [ ] **Step 6: Commit** `feat(instagram): chave de contato ig: e canal da conversa`.

### Task 2: Instagram Graph client and account storage

**Files:**
- Create: `backend/src/modules/instagram/instagram.client.ts`, `instagram.client.test.ts`
- Create: `backend/src/modules/instagram/instagram.account.ts`, `instagram.account.test.ts`

**Interfaces:**
- Produces (client, all take an injectable `fetchImpl = fetch` last param for tests):
  - `splitInstagramText(text: string, maxBytes = 1000): string[]`
  - `sendInstagramText(p: { igUserId: string; token: string; igsid: string; text: string; humanAgent?: boolean }): Promise<string[]>` (message ids; one POST per chunk, in order)
  - `getInstagramProfile(p: { igsid: string; token: string }): Promise<{ name?: string; username?: string } | null>` (null on error)
  - `exchangeCodeForToken(code: string, redirectUri: string): Promise<{ token: string; igUserId: string; expiresAt: Date }>` (code → short → long-lived)
  - `refreshInstagramToken(token: string): Promise<{ token: string; expiresAt: Date }>`
  - `subscribeInstagramMessages(p: { igUserId: string; token: string }): Promise<void>`
  - `InstagramApiError extends Error { status: number; code?: number }`
- Produces (account): `type InstagramAccount = { igUserId: string; username: string | null; token: string; expiresAt: string }`; `getInstagramAccount(companyId): Promise<InstagramAccount | null>` (token opened); `saveInstagramAccount(companyId, acc)` (token sealed); `deleteInstagramAccount(companyId)`; `findCompanyIdByIgUserId(igUserId): Promise<string | null>`; `listAccountsExpiringBefore(date): Promise<Array<{ companyId: string; account: InstagramAccount }>>`.

- [ ] **Step 1: Write failing tests:** `splitInstagramText('a'.repeat(2500))` gives 3 chunks each ≤1000 bytes and joins back to the input; a string of 600 `'é'` (2 bytes each) gives chunks that are valid UTF-8 and ≤1000 bytes; prefer splitting at the last `\n` or space before the limit. `sendInstagramText` with a fake fetch posts to `https://graph.instagram.com/v27.0/IG1/messages` with Bearer header and body `{recipient:{id:'U1'},message:{text}}`, and adds `tag:'HUMAN_AGENT'` only when `humanAgent`. Non-2xx → `InstagramApiError` with status. `exchangeCodeForToken` calls the two endpoints in order and returns `expiresAt ≈ now + expires_in`. Account: save then get round-trips the token and the stored `configValue.token` is not the plain token.
- [ ] **Step 2: Run** `npx vitest run src/modules/instagram` — Expected: FAIL.
- [ ] **Step 3: Implement** both files. Account uses `saveSettingValue` / `prisma.companySetting` with key `instagram_account`; `findCompanyIdByIgUserId` queries `config_value->>'igUserId'`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(instagram): cliente da Graph API e conta do estúdio`.

### Task 3: sendToContact and the messaging window

**Files:**
- Create: `backend/src/modules/channels/sendToContact.ts`, `sendToContact.test.ts`
- Modify: `backend/src/modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.routes.ts:169` (inbox send, `human: true`; 409 on `ChannelWindowError`)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.send.ts:46` (`human: true`; keep the existing 502 mapping for other failures, 409 for the window)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.deposit.ts:45` (bot-side message, `human: false`)

**Interfaces:**
- Consumes: Task 1 `isInstagramKey`, `igsidFromKey`; Task 2 `getInstagramAccount`, `sendInstagramText`.
- Produces: `sendToContact(companyId: string, contactKey: string, text: string, opts?: { human?: boolean; now?: Date }): Promise<void>`; `ChannelWindowError` (message = the Global Constraints window text); `instagramReplyWindow(lastCustomerMessageAt: Date | null, now: Date): 'open' | 'human_only' | 'closed'` (≤24h open, ≤7d human_only, else closed); `InstagramNotConnectedError`.
- Records every sent Instagram message id in `whatsapp_message_dedupe` with `provider='instagram'`, `direction='out'` (Review Focus 1).

- [ ] **Step 1: Write failing tests:** WhatsApp key calls `whatsappManager.sendText(companyId, key, text)` and never the Instagram client. `ig:U1` with last customer message 2h ago → `sendInstagramText` without tag. 3 days ago + `human:true` → with `humanAgent:true`. 3 days ago + `human:false` → throws `ChannelWindowError`. 8 days ago + `human:true` → throws `ChannelWindowError`. Not connected → `InstagramNotConnectedError`. Sent ids are inserted into dedupe as `out`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; the window reads `lastCustomerMessageAt` from the conversation by `(companyId, phone=contactKey)`. Swap the three call sites.
- [ ] **Step 4: Run** channels tests + whole suite — Expected: PASS (update existing quote/inbox tests that mocked `whatsappManager.sendText` to mock `sendToContact`).
- [ ] **Step 5: Commit** `feat(instagram): envio por canal com janela de 24h/7d`.

### Task 4: Webhook

**Files:**
- Create: `backend/src/modules/instagram/instagram.webhook.ts` (pure parse + signature), `instagram.webhook.test.ts`
- Create: `backend/src/modules/instagram/instagram.routes.ts` (public router: `GET/POST /webhook`, `GET /callback` placeholder filled in Task 6)
- Modify: `backend/src/server.ts:120` (raw body also for `/api/instagram/webhook`), `backend/src/routes/public.routes.ts` or `server.ts` (mount `app.use('/api/instagram', instagramPublicRoutes)` before `/api`)

**Interfaces:**
- Consumes: Tasks 1–3; `dispatchWhatsAppInboundMessage` (`backend/src/modules/whatsapp/whatsappInboundDispatcher.service.ts`), `appendInboxMessage`, `mergeInboxConversationMetadataByPhone`.
- Produces: `verifyInstagramSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean` (timing-safe); `parseInstagramEvents(body: unknown): InstagramEvent[]` where `InstagramEvent = { igUserId: string; igsid: string; mid: string; text: string; imageUrl?: string; media?: 'audio'|'video'|'document'; isEcho: boolean; timestamp: number }` (for echoes `igsid` = `recipient.id`); `handleInstagramEvent(ev: InstagramEvent): Promise<void>`.

- [ ] **Step 1: Write failing tests:** signature valid/invalid/missing header; parse of text, image (`attachments[0].type==='image'` → `imageUrl`), echo (sender is the business → `isEcho`, `igsid` = recipient), `is_deleted` and `is_unsupported` dropped, non-`instagram` object → `[]`. `handleInstagramEvent`: unknown `igUserId` → no dispatch; duplicate `mid` (dedupe insert conflict) → no dispatch; echo whose `mid` is already in dedupe as `out` → nothing logged; echo not in dedupe → `appendInboxMessage` with `source:'human'`, no dispatch; text → `dispatchWhatsAppInboundMessage({phone:'ig:U1', text})` then `sendToContact` with the reply; image → downloads `imageUrl` (fake fetch) and passes `image:{buffer,mime}` plus `media:'image'`; first contact stores `metadata.instagram = {username, name}` via `getInstagramProfile`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** `GET /webhook`: if `hub.mode==='subscribe'` and `hub.verify_token===INSTAGRAM_WEBHOOK_VERIFY_TOKEN` reply `hub.challenge` (200), else 403. `POST /webhook`: verify signature (401 on fail), reply 200 immediately, then process events sequentially with errors logged via `appLogger` (never thrown to Express).
- [ ] **Step 4: Run** — Expected: PASS; whole suite green.
- [ ] **Step 5: Commit** `feat(instagram): webhook de mensagens`.

### Task 5: Bot asks the WhatsApp number before confirming

**Files:**
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.types.ts` (`awaitingField` gains `'customer_phone'`; `data.customerPhone?: string | null`)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.service.ts` (gate before the `state.step === 'confirming'` handlers at lines ~308/330; handler for `awaitingField === 'customer_phone'` near line 212)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.confirming.ts` (new param `customerPhone: string`, used for `createAgendaBooking`, `ensureCustomerAccount`, `createQuoteBooking`; `phone` stays the state key)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.deposit.ts` (`createQuoteBooking` gains optional `customerPhone`; quote lookup keeps `phone`, booking uses `customerPhone ?? phone`)
- Test: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.instagram.test.ts`

**Interfaces:**
- Consumes: Task 1 `isInstagramKey`.
- Produces: `parseWhatsAppNumber(text: string): string | null` (digits; accepts 10–11 digits, or 12–13 starting with `55`; returns without `55`), exported from `agendaWhatsAppAgent.registration.ts`.

- [ ] **Step 1: Write failing tests:** `parseWhatsAppNumber('(11) 98765-4321')==='11987654321'`, `('+55 11 98765-4321')==='11987654321'`, `('123')===null`. Agent with key `ig:U1`, state at `confirming`, no `customerPhone`, text `sim` → reply is the exact ask copy, `awaitingField==='customer_phone'`, no booking created. Then `11987654321` → state has `customerPhone`, reply is the confirmation prompt again. Then `sim` → `createAgendaBooking` called with `phone:'11987654321'` and state saved/cleared under `ig:U1`. Invalid number → exact invalid copy. WhatsApp key at `confirming` + `sim` → books with its own phone, never asks (regression).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; on success also `mergeInboxConversationMetadataByPhone({phone: key, metadata:{whatsappPhone}})`.
- [ ] **Step 4: Run** agent tests + whole suite — Expected: PASS.
- [ ] **Step 5: Commit** `feat(instagram): bot pede o WhatsApp antes de confirmar`.

### Task 6: Connect, disconnect and token refresh

**Files:**
- Create: `backend/src/modules/instagram/instagram.connect.ts`, `instagram.connect.test.ts`
- Modify: `backend/src/modules/instagram/instagram.routes.ts` (public `GET /callback`)
- Create: `backend/src/modules/instagram/instagram.agendaRoutes.ts` (authenticated, mounted in `backend/src/routes/index.ts` under `/agenda/instagram`: `GET /account`, `GET /connect`, `DELETE /account`)
- Modify: `backend/src/services/scheduler.service.ts` (daily `'40 4 * * *'` → `refreshExpiringInstagramTokensTick`)

**Interfaces:**
- Consumes: Task 2; `signOAuthState` / `verifyOAuthState` (`backend/src/modules/mercadopago-accounts/mercadopago-accounts.controller.verifyOAuthState.ts`), `resolveBaseUrl` (`...controller.shared.ts`).
- Produces: `buildInstagramAuthUrl(companyId: string, returnTo?: string): string | null` (null when env missing); `completeInstagramConnect(code: string, state: string): Promise<{ companyId: string; returnTo?: string }>`; `refreshExpiringInstagramTokensTick(now?: Date): Promise<number>` (refreshes accounts expiring within 10 days; on failure notifies the owner once via existing owner-notification path and logs).
- `GET /account` returns `{ available: boolean, connected: boolean, username: string | null, expiresAt: string | null }` — never the token.

- [ ] **Step 1: Write failing tests:** auth URL contains `client_id`, encoded redirect `/api/instagram/callback`, both scopes, signed `state`, `response_type=code`; env missing → null. `completeInstagramConnect` with tampered state → throws; valid → exchanges code, fetches username (`GET /me?fields=user_id,username`), saves account, subscribes messages. Tick refreshes only accounts expiring within 10 days and saves the new token.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; callback redirects to `returnTo || '/agenda/configuracoes'` with `?instagram=ok` or `?instagram=erro`.
- [ ] **Step 4: Run** — Expected: PASS; whole suite green.
- [ ] **Step 5: Commit** `feat(instagram): conectar conta e renovar token`.

### Task 7: Frontend

**Files:**
- Create: `frontend/src/agenda/components/InstagramConnectCard.tsx` (in `ConfiguracoesPage.tsx` `geral` tab after `QuoteDepositCard`)
- Create: `frontend/src/agenda/services/instagram.service.ts`
- Modify: `frontend/src/agenda/pages/WhatsAppInboxPage.tsx` (lines ~211, ~241: channel icon + `@username` instead of the `ig:` key; composer disabled with reason when the window is closed)
- Modify: `frontend/src/agenda/pages/KanbanPage.tsx:105` (icon; name fallback to `@username`)
- Modify: `backend/src/modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.service.ts` list/thread payloads: add `channel`, `displayName` (`metadata.instagram.username` → `@username`), `replyWindow` (`instagramReplyWindow` for instagram, `'open'` for whatsapp)

**Interfaces:**
- Consumes: Task 6 routes; Task 3 `instagramReplyWindow`.

- [ ] **Step 1: Backend test first:** inbox list for an `ig:` conversation returns `channel:'instagram'`, `displayName:'@fulano'`, `replyWindow` per `lastCustomerMessageAt`. Run — Expected: FAIL. Implement — PASS.
- [ ] **Step 2: Build the card:** unavailable (`available:false`) → "Integração com Instagram indisponível"; disconnected → "Conectar Instagram" (navigates to the URL from `GET /connect`); connected → `@username`, "Desconectar". Toast on `?instagram=ok|erro`. Use the existing design-system tokens and card pattern of `QuoteDepositCard`.
- [ ] **Step 3: Inbox/Kanban** changes; search filter matches `displayName` too.
- [ ] **Step 4: Run** `npm run build` in `frontend/` — Expected: success.
- [ ] **Step 5: Commit** `feat(instagram): conexão e canal no inbox`.
