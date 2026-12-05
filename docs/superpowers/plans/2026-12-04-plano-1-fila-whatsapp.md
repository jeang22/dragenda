# Plano 1 — Fila de saída do WhatsApp e aviso de conexão

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todo envio de automação, notificação e marketing passa por uma fila persistente por barbearia, com espaçamento, limites, horário de silêncio e descadastro. O painel mostra a fila e avisa quando o WhatsApp cai.

**Architecture:** Tabela `WhatsAppOutboxMessage` no Postgres. Um worker no processo da instância 0 (o mesmo que segura as sessões Baileys) envia uma mensagem por vez por barbearia, e as barbearias rodam em tarefas independentes. As regras (espera, limites, silêncio, nova tentativa) ficam num módulo puro testado com vitest. O envio em si reaproveita `sendTransactionalWhatsAppText`. Quem precisava do resultado do envio registra um tratador por `kind`.

**Tech Stack:** Express, Prisma 7 + Postgres, node-cron/setInterval, Baileys, vitest, React + Tailwind (tokens do design system).

**Spec:** [docs/superpowers/specs/2026-12-04-whatsapp-retencao-fidelidade-design.md](../specs/2026-12-04-whatsapp-retencao-fidelidade-design.md), seções 5.1 e 5.2.

**Não é repositório git:** no lugar de "commit", cada tarefa termina com `npm run typecheck` e `npm test` verdes em `backend/`. No frontend, `npx tsc --noEmit` em `frontend/`.

## Global Constraints

- Prioridades: `0` operacional imediata, `1` automação operacional, `2` promocional.
- Espera Baileys: prioridade 0 → 2000–5000 ms; prioridades 1 e 2 → 15000–45000 ms. Provedor `official`: espera 0 e sem limite por hora/dia.
- Limites por barbearia (prioridades 1 e 2, só Baileys): 40/hora e 250/dia. A prioridade 0 nunca é limitada.
- Silêncio para a prioridade 2: 21:00–08:00 em `APP_TIMEZONE` ([config/timezone.ts](../../../backend/src/config/timezone.ts)), para os dois provedores.
- Limite por cliente: no máximo 1 mensagem de prioridade 2 a cada 7 dias por telefone. O excedente é gravado como `CANCELLED` com `lastError = 'client_promo_cap'`.
- Descadastrado + prioridade 2 → gravado como `CANCELLED` com `lastError = 'opted_out'`.
- Até 3 tentativas em erro transitório. `SENDING` há mais de 5 min vira `FAILED` com `lastError = 'interrupted'` e nunca é reenviado.
- Fora da fila (continuam diretos): respostas do bot, follow-up de 15 min do bot, respostas manuais da caixa de entrada, envios de teste do painel (`whatsapp.routes.routes.provider.ts`, `whatsapp.routes.routes.testagendatemplates.ts`).
- Configuração por barbearia na chave `companySetting` `whatsapp_outbox_settings`.
- Telefone sempre normalizado com `normalizePhoneForWhatsapp` (formato `55DDDNÚMERO`) antes de gravar ou comparar.
- Logs com prefixo `[whatsapp-outbox]`; telefone mascarado com `maskPhoneForLog`, salvo se `shouldLogPii()`.
- UI: classes `ui-btn`, `ui-field`, `ui-status-*`, `ui-alert` de `frontend/src/index.css`; não usar `tabular-nums`; não usar `bg-slate-900` para superfície neutra.

## Review Focus

1. **Barbearia desconectada por horas:** as mensagens ficam `PENDING`. Ao reconectar, lembrete de horário já passado não sai (`expiresAt`), e o restante sai respeitando a espera. Testado em `decideAfterSend` (Tarefa 2) e na verificação manual da Tarefa 5.
2. **Borda do horário de silêncio** (20:59, 21:00, 07:59, 08:00, virada da meia-noite): a prioridade 2 só sai fora da janela. Teste em `quietHoursEnd` (Tarefa 2).
3. **Mesmo cliente com telefone em formatos diferentes** (`+55 (11) 9…`, `11 9…`, `5511…`): descadastro e limite por cliente precisam reconhecer como o mesmo número. Teste em `normalizeOutboxPhone` (Tarefa 2).
4. **Configuração inválida vinda do painel** (negativo, mínimo > máximo, texto): é normalizada para valores seguros, sem quebrar o worker. Teste em `normalizeOutboxSettings` (Tarefa 2).
5. **Barbearia com API oficial:** sem espera e sem limite por hora/dia, mas com silêncio e limite por cliente. Testes em `computeGapMs` e `allowedPriorities` (Tarefa 2).

---

### Tarefa 1: Tabelas da fila e do descadastro

**Files:**
- Modify: `backend/prisma/schema.prisma` (novos models + relações em `Company`)
- Create: `backend/prisma/migrations/20261204000000_whatsapp_outbox/migration.sql`

**Interfaces:**
- Produces: models `WhatsAppOutboxMessage` e `WhatsAppOptOut` (delegados Prisma `whatsAppOutboxMessage` e `whatsAppOptOut`).

- [ ] **Step 1: Adicionar os models**

`WhatsAppOutboxMessage`:
- `id` String uuid (`gen_random_uuid()`), `companyId`, `toPhone`, `text`
- `priority` Int, `kind` String, `status` String default `"PENDING"` (`PENDING | SENDING | SENT | FAILED | CANCELLED | EXPIRED`)
- `notBefore` Timestamptz default now, `expiresAt` Timestamptz?, `dedupeKey` String?
- `attempts` Int default 0, `lastError` String?, `sentAt` Timestamptz?
- `providerMessageId` String?, `metadata` Json?, `createdAt`, `updatedAt`
- Índices: `@@index([companyId, status, priority, notBefore])`, `@@index([companyId, toPhone, priority, createdAt])`, `@@index([status, updatedAt])`
- Relação com `Company` `onDelete: Cascade`.

`WhatsAppOptOut`: `id`, `companyId`, `phone`, `createdAt`, `@@unique([companyId, phone])`, relação com `Company` `onDelete: Cascade`.

- [ ] **Step 2: Escrever `migration.sql` à mão**, no padrão de `20261106000000_agenda_queue/migration.sql`, mais o índice parcial:

```sql
CREATE UNIQUE INDEX "WhatsAppOutboxMessage_companyId_dedupeKey_active_key"
  ON "WhatsAppOutboxMessage"("companyId", "dedupeKey")
  WHERE "dedupeKey" IS NOT NULL AND "status" <> 'CANCELLED';
```

- [ ] **Step 3: Aplicar e gerar**

Run: `cd backend && npm run db:migrate:dev && npm run db:generate && npm run typecheck`
Expected: migration aplicada, typecheck sem erros.

---

### Tarefa 2: Regras da fila (módulo puro)

**Files:**
- Create: `backend/src/modules/whatsapp-outbox/whatsappOutbox.policy.ts`
- Test: `backend/src/modules/whatsapp-outbox/whatsappOutbox.policy.test.ts`

**Interfaces:**
- Produces:
  - `type OutboxPriority = 0 | 1 | 2`
  - `type OutboxProvider = 'baileys' | 'official'`
  - `type OutboxSettings = { gapP0Ms: [number, number]; gapP12Ms: [number, number]; maxPerHour: number; maxPerDay: number; quietStartMin: number; quietEndMin: number; clientPromoWindowDays: number; clientPromoMax: number }`
  - `DEFAULT_OUTBOX_SETTINGS: OutboxSettings` = `{ gapP0Ms: [2000, 5000], gapP12Ms: [15000, 45000], maxPerHour: 40, maxPerDay: 250, quietStartMin: 1260, quietEndMin: 480, clientPromoWindowDays: 7, clientPromoMax: 1 }`
  - `normalizeOutboxSettings(raw: unknown): OutboxSettings`
  - `normalizeOutboxPhone(raw: unknown): string | null` — delega para `normalizePhoneForWhatsapp` de `agenda-waitlist/agendaWaitlistOffers.service.shared.ts`
  - `computeGapMs(priority: OutboxPriority, provider: OutboxProvider, s: OutboxSettings, rand: () => number): number`
  - `quietHoursEnd(now: Date, s: OutboxSettings): Date | null` — fim da janela em que `now` está, ou `null` fora dela; usa `getPartsInAppTimeZone` / `makeDateInAppTimeZone`
  - `allowedPriorities(input: { now: Date; provider: OutboxProvider; s: OutboxSettings; sentLastHour: number; sentToday: number }): OutboxPriority[]`
  - `decideAfterSend(input: { sent: boolean; reason?: string; attempts: number }): { status: 'SENT' | 'FAILED' | 'PENDING'; retryInMs?: number; keepAttempt: boolean }`

- [ ] **Step 1: Escrever os testes**

```ts
describe('normalizeOutboxSettings', () => {
  it('lixo vira padrão', () => expect(normalizeOutboxSettings('x')).toEqual(DEFAULT_OUTBOX_SETTINGS));
  it('mínimo > máximo é trocado', () =>
    expect(normalizeOutboxSettings({ gapP12Ms: [50000, 10000] }).gapP12Ms).toEqual([10000, 50000]));
  it('negativos viram padrão', () =>
    expect(normalizeOutboxSettings({ maxPerHour: -5 }).maxPerHour).toBe(40));
});
describe('normalizeOutboxPhone', () => {
  it.each(['+55 (11) 98888-7777', '11988887777', '5511988887777'])('%s', (p) =>
    expect(normalizeOutboxPhone(p)).toBe('5511988887777'));
  it('vazio', () => expect(normalizeOutboxPhone('')).toBeNull());
});
describe('computeGapMs', () => {
  it('p0 baileys no intervalo', () => expect(computeGapMs(0, 'baileys', DEFAULT_OUTBOX_SETTINGS, () => 0)).toBe(2000));
  it('p2 baileys topo', () => expect(computeGapMs(2, 'baileys', DEFAULT_OUTBOX_SETTINGS, () => 1)).toBe(45000));
  it('official sem espera', () => expect(computeGapMs(2, 'official', DEFAULT_OUTBOX_SETTINGS, () => 0.5)).toBe(0));
});
describe('quietHoursEnd (APP_TIMEZONE America/Sao_Paulo)', () => {
  // horários locais, -03:00
  it('20:59 fora', () => expect(quietHoursEnd(new Date('2026-12-08T20:59:00-03:00'), D)).toBeNull());
  it('21:00 dentro, termina 08:00 do dia seguinte', () =>
    expect(quietHoursEnd(new Date('2026-12-08T21:00:00-03:00'), D)?.toISOString()).toBe('2026-12-09T11:00:00.000Z'));
  it('02:00 dentro, termina 08:00 do mesmo dia', () =>
    expect(quietHoursEnd(new Date('2026-12-09T02:00:00-03:00'), D)?.toISOString()).toBe('2026-12-09T11:00:00.000Z'));
  it('07:59 dentro', () => expect(quietHoursEnd(new Date('2026-12-09T07:59:00-03:00'), D)).not.toBeNull());
  it('08:00 fora', () => expect(quietHoursEnd(new Date('2026-12-09T08:00:00-03:00'), D)).toBeNull());
});
describe('allowedPriorities', () => {
  const day = new Date('2026-12-08T14:00:00-03:00');
  const night = new Date('2026-12-08T22:00:00-03:00');
  it('dia, sem limite atingido', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 0 })).toEqual([0, 1, 2]));
  it('noite tira p2', () =>
    expect(allowedPriorities({ now: night, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 0 })).toEqual([0, 1]));
  it('limite/hora só deixa p0', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 40, sentToday: 40 })).toEqual([0]));
  it('limite/dia só deixa p0', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 250 })).toEqual([0]));
  it('official ignora limites mas respeita silêncio', () =>
    expect(allowedPriorities({ now: night, provider: 'official', s: D, sentLastHour: 999, sentToday: 999 })).toEqual([0, 1]));
});
describe('decideAfterSend', () => {
  it('enviado', () => expect(decideAfterSend({ sent: true, attempts: 1 }).status).toBe('SENT'));
  it('desconectado volta sem gastar tentativa', () =>
    expect(decideAfterSend({ sent: false, reason: 'whatsapp_disconnected', attempts: 1 })).toEqual({ status: 'PENDING', keepAttempt: false }));
  it.each(['number_not_on_whatsapp', 'refuse_send_to_self', 'empty_message', 'missing_params'])('%s é permanente', (reason) =>
    expect(decideAfterSend({ sent: false, reason, attempts: 1 }).status).toBe('FAILED'));
  it('transitório 1ª tentativa: retry 60s', () =>
    expect(decideAfterSend({ sent: false, reason: 'no_ack_timeout', attempts: 1 })).toEqual({ status: 'PENDING', retryInMs: 60000, keepAttempt: true }));
  it('transitório 2ª: 120s', () =>
    expect(decideAfterSend({ sent: false, reason: 'boom', attempts: 2 }).retryInMs).toBe(120000));
  it('transitório 3ª: desiste', () =>
    expect(decideAfterSend({ sent: false, reason: 'boom', attempts: 3 }).status).toBe('FAILED'));
});
```

(`D` = `DEFAULT_OUTBOX_SETTINGS`.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npx vitest run src/modules/whatsapp-outbox/whatsappOutbox.policy.test.ts`
Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `whatsappOutbox.policy.ts`** com as assinaturas acima.
  - `computeGapMs`: `min + round(rand() * (max - min))`.
  - A janela de silêncio pode atravessar a meia-noite: dentro se `start > end ? (m >= start || m < end) : (m >= start && m < end)`, com `m` = minutos locais.

- [ ] **Step 4: Rodar e ver passar**

Run: mesmo comando. Expected: PASS.

---

### Tarefa 3: Descadastro por "parar/sair"

**Files:**
- Create: `backend/src/modules/whatsapp-outbox/whatsappOptOut.ts`
- Test: `backend/src/modules/whatsapp-outbox/whatsappOptOut.test.ts`
- Modify: `backend/src/modules/whatsapp/whatsappInboundDispatcher.service.ts` (antes de `handleAgendaWhatsAppIncomingMessage`)

**Interfaces:**
- Consumes: `normalizeOutboxPhone` (Tarefa 2).
- Produces:
  - `isOptOutText(text: string): boolean`
  - `markOptOut(companyId: string, phone: string): Promise<void>` (upsert)
  - `isOptedOut(companyId: string, phone: string): Promise<boolean>`

- [ ] **Step 1: Testes**

```ts
it.each(['parar', 'PARAR', ' sair ', 'Pare', 'stop', 'descadastrar', 'parar!'])('"%s" é descadastro', (t) =>
  expect(isOptOutText(t)).toBe(true));
it.each(['quero parar de pintar o cabelo', 'sair 15h?', 'sim', ''])('"%s" não é', (t) =>
  expect(isOptOutText(t)).toBe(false));
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/modules/whatsapp-outbox/whatsappOptOut.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Mensagem inteira, minúscula, sem acento e sem pontuação, igual a um de `parar | pare | sair | stop | descadastrar`.
- [ ] **Step 4: Ligar no inbound.** Em `dispatchWhatsAppInboundMessage`, depois de `appendInboxMessage` da mensagem recebida:
  1. se `isOptOutText(input.text)`, chamar `markOptOut`;
  2. retornar `{ reply: 'Pronto, você não vai mais receber mensagens promocionais. Lembretes dos seus agendamentos continuam chegando.' }`;
  3. registrar a resposta no inbox como já é feito para `reply`;
  4. não chamar o agente.
- [ ] **Step 5: Verificar.** `npm test && npm run typecheck` → PASS.

---

### Tarefa 4: Serviço da fila (enfileirar, tratadores, configuração)

**Files:**
- Create: `backend/src/modules/whatsapp-outbox/whatsappOutbox.service.ts`

**Interfaces:**
- Consumes: Tarefas 1–3; `WhatsAppDispatchResult` de `whatsapp/whatsappNotificationDispatcher.service.ts`.
- Produces:
  - `type OutboxStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELLED' | 'EXPIRED'`
  - `type OutboxRow` = linha Prisma de `WhatsAppOutboxMessage`
  - `type EnqueueInput = { companyId: string; to: string; text: string; priority: OutboxPriority; kind: string; notBefore?: Date; expiresAt?: Date; dedupeKey?: string; metadata?: Record<string, unknown> }`
  - `enqueueWhatsAppMessage(input: EnqueueInput): Promise<{ id: string; status: OutboxStatus; deduped: boolean; reason?: string }>`
  - `type OutboxHandler = (msg: OutboxRow, result: WhatsAppDispatchResult | null) => Promise<void>`
  - `registerOutboxHandler(kind: string, handler: OutboxHandler): void`
  - `runOutboxHandler(msg: OutboxRow, result: WhatsAppDispatchResult | null): Promise<void>` (chamada pelo worker; um erro no tratador vira log e não muda o status)
  - `getOutboxSettings(companyId: string): Promise<OutboxSettings>`
  - `saveOutboxSettings(companyId: string, raw: unknown): Promise<OutboxSettings>`
  - `cancelOutboxMessage(companyId: string, id: string): Promise<boolean>` (só cancela `PENDING`)

- [ ] **Step 1: Implementar `enqueueWhatsAppMessage`**, nesta ordem:
  1. Telefone inválido ou texto vazio → lança `Error('invalid_outbox_message')`.
  2. Com `dedupeKey`: se existir linha não `CANCELLED` com o mesmo `(companyId, dedupeKey)`, retorna ela com `deduped: true`. Na corrida, capturar a violação do índice único (`P2002` ou o código do Postgres `23505` em raw) e buscar a linha existente.
  3. Prioridade 2 + `isOptedOut` → grava `CANCELLED` com `lastError: 'opted_out'`.
  4. Prioridade 2 + contagem de mensagens de prioridade 2 para o mesmo `toPhone` com status `PENDING | SENDING | SENT` e `createdAt` nos últimos `clientPromoWindowDays` maior ou igual a `clientPromoMax` → grava `CANCELLED` com `lastError: 'client_promo_cap'`.
  5. Senão, grava `PENDING`.
- [ ] **Step 2: Implementar o resto das funções.** Os tratadores ficam num `Map<string, OutboxHandler>` em memória.
- [ ] **Step 3: Verificar.** `npm run typecheck` → PASS.

---

### Tarefa 5: Worker e agendamento

**Files:**
- Create: `backend/src/modules/whatsapp-outbox/whatsappOutbox.worker.ts`
- Create: `backend/src/modules/whatsapp-outbox/whatsappOutbox.handlers.ts` (importa os módulos que registram tratadores; começa vazio e as Tarefas 6–9 adicionam)
- Modify: `backend/src/services/scheduler.service.ts`

**Interfaces:**
- Consumes: Tarefas 2 e 4; `sendTransactionalWhatsAppText`; `getProvider` de `whatsapp/whatsapp.routes.getProvider.ts`; `whatsappManager.getStatus(companyId).connected`.
- Produces: `runWhatsAppOutboxTick(now?: Date): Promise<void>`; `countPendingOutbox(companyId: string): Promise<number>`.

- [ ] **Step 1: Implementar `runWhatsAppOutboxTick`.** Ela deve voltar rápido, sem esperar os envios:
  1. **Recuperação:** `SENDING` com `updatedAt` mais antigo que 5 min → `FAILED` com `lastError: 'interrupted'`; chamar `runOutboxHandler(msg, null)`.
  2. **Expiração:** `PENDING` com `expiresAt < now` → `EXPIRED`; chamar `runOutboxHandler(msg, null)`.
  3. **Barbearias com fila:** `companyId` distintos com `PENDING` e `notBefore <= now`.
  4. **Para cada barbearia que não está em `inFlight: Set<string>` e cuja `nextAllowedAt: Map<string, number>` já passou:** colocar em `inFlight` e disparar `processCompany(companyId)` **sem `await`**. Remover de `inFlight` no `finally`.
- [ ] **Step 2: Implementar `processCompany`.**
  1. Pegar provedor e configuração. Se for Baileys e não estiver conectado, retornar sem enviar nada.
  2. Contar os envios `SENT` de prioridade ≥ 1 na última hora e desde o início do dia (`startOfDayInAppTimeZone`) e chamar `allowedPriorities`.
  3. Reservar uma mensagem com SQL cru:

```sql
UPDATE "WhatsAppOutboxMessage" SET status='SENDING', attempts=attempts+1, "updatedAt"=now()
WHERE id = (SELECT id FROM "WhatsAppOutboxMessage"
  WHERE "companyId"=$1 AND status='PENDING' AND "notBefore"<=now() AND priority = ANY($2::int[])
  ORDER BY priority, "notBefore", "createdAt" LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING *;
```

  4. Enviar com `sendTransactionalWhatsAppText({ companyId, to: toPhone, text, bypassThrottle: true, checkExists: true, awaitAckMs })`. `awaitAckMs` vem de `AGENDA_WHATSAPP_AWAIT_ACK_MS`. O envio fica dentro de `Promise.race` com timeout de 60 s; estourar conta como `reason: 'outbox_timeout'`.
  5. Aplicar `decideAfterSend`:
     - `SENT` → gravar `sentAt` e `providerMessageId`.
     - `PENDING` → `notBefore = now + retryInMs`, ou `now` se não vier `retryInMs`. Se `keepAttempt` for `false`, decrementar `attempts`.
     - `FAILED` → gravar `lastError`.
  6. Chamar `runOutboxHandler` quando o status final for `SENT` ou `FAILED`.
  7. `nextAllowedAt = Date.now() + computeGapMs(priority, provider, s, Math.random)`.
- [ ] **Step 3: Agendar.** Em `initScheduledTasks`:
  - importar `./../modules/whatsapp-outbox/whatsappOutbox.handlers`;
  - adicionar a chave `whatsappOutbox` em `runningLocks`;
  - `setInterval(() => runWithLock('whatsappOutbox', () => runWhatsAppOutboxTick()), 2000)`;
  - adicionar a linha de log `[CRON]   - WhatsApp Outbox: fila de envio (a cada 2s)`.

  O guard de `disableSchedulers` já impede que isso rode fora da instância 0.
- [ ] **Step 4: Verificação manual.** Com `npm run dev` e uma barbearia de teste conectada:
  1. Inserir 3 linhas `PENDING` de prioridade 1 para um número de teste (via `prisma studio` ou SQL).
  2. Esperado nos logs `[whatsapp-outbox]`: 3 envios, com 15–45 s entre eles.
  3. Desconectar o WhatsApp e inserir mais 1 linha. Ela fica `PENDING`; ao reconectar, sai.
  4. Matar o processo durante um envio (`SENDING`). Depois de 5 min ela vira `FAILED interrupted` e não é reenviada.
- [ ] **Step 5:** `npm test && npm run typecheck` → PASS.

---

### Tarefa 6: Migrar envios de prioridade 0

**Files (Modify):**
- `backend/src/modules/agenda-notifications/agendaBookingConfirmations.service.ts:162`
- `backend/src/modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick.ts:197` (confirmação de agendamento)
- `backend/src/modules/agenda-queue/agendaQueue.service.joinQueue.ts:198`
- `backend/src/modules/public-agenda/publicAgenda.routes.waitlist.ts:115` e `:273`
- `backend/src/modules/whatsapp-outbox/whatsappOutbox.handlers.ts`

**Interfaces:**
- Consumes: `enqueueWhatsAppMessage`, `registerOutboxHandler` (Tarefa 4).

**Regra de migração (vale também para as Tarefas 7–9):**
- Troque a chamada `sendTransactionalWhatsAppText` por `enqueueWhatsAppMessage`, com `metadata` carregando o id de referência (`bookingId`, `entryId`, `sendId`).
- Se o código gravava o resultado do envio em metadata do registro, essa gravação passa para um tratador do `kind`. No momento de enfileirar, grava só `<campo>QueuedAt` e `outboxId`.
- Se o resultado só era devolvido na resposta HTTP, devolva `whatsappSent = status === 'PENDING'` e `whatsappReason = reason`.

`kind`s e `dedupeKey`s:
- confirmação de agendamento: `kind: 'booking_confirmation'`, `dedupeKey: confirm:{bookingId}`
- entrada na fila de atendimento: `kind: 'queue_join'`, sem `dedupeKey`
- entrada na lista de espera: `kind: 'waitlist_joined'`, sem `dedupeKey`

- [ ] **Step 1:** Migrar os 5 pontos. O tratador de `booking_confirmation` reproduz a gravação atual de `confirmationAttempts` e do resultado no metadata do agendamento.
- [ ] **Step 2: Verificação manual.** Agendar pelo site: a confirmação chega em 2–5 s e o metadata do agendamento mostra o resultado depois do envio.
- [ ] **Step 3:** `npm run typecheck` → PASS.

---

### Tarefa 7: Migrar lembrete e link de avaliação (prioridade 1)

**Files (Modify):**
- `backend/src/modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service.ts:88` (lembrete)
- `backend/src/modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp.part3.ts:88`
- `backend/src/modules/whatsapp-outbox/whatsappOutbox.handlers.ts`

**Envios:**
- Lembrete: `kind: 'reminder'`, `dedupeKey: reminder:{bookingId}`, `expiresAt: booking.startsAt`.
  - O tick passa a pular agendamentos com `meta.whatsapp.reminderQueuedAt`.
  - O tratador grava `reminderSentAt` em `SENT`, ou os campos `reminderLast*` em `FAILED`/`EXPIRED`, como hoje.
- Avaliação: `kind: 'review_link'`, `dedupeKey: review:{bookingId}`. Tratador equivalente.

- [ ] **Step 1:** Migrar os dois pontos e registrar os tratadores.
- [ ] **Step 2: Verificação manual.**
  - Um agendamento de teste dentro da janela de lembrete gera exatamente 1 linha na fila, mesmo com o tick rodando várias vezes.
  - Com o WhatsApp desconectado até depois do horário do agendamento, a linha vira `EXPIRED` e não sai.
- [ ] **Step 3:** `npm run typecheck` → PASS.

---

### Tarefa 8: Migrar oferta da lista de espera (prioridade 1)

**Files (Modify):**
- `backend/src/modules/agenda-waitlist/agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist.part2.ts:164-215`
- `backend/src/modules/agenda-waitlist/agendaWaitlistOffers.service.runAgendaWaitlistOffersTick.ts:144`
- `backend/src/modules/whatsapp-outbox/whatsappOutbox.handlers.ts`

**Oferta:** `kind: 'waitlist_offer'`, `dedupeKey: offer:{entryId}:{slotStartsAtIso}`, `expiresAt: agora + TTL` (se a mensagem não sair dentro do TTL, não sai mais), `metadata: { entryId, ttlMinutes }`.
- **Ao enfileirar:** a entrada vira `OFFERED`, com `whatsapp.waitlistOfferQueuedAt` e `whatsapp.waitlistOfferOutboxId`.
- **Prazo conta do envio (spec 5.1).** No tick (`runAgendaWaitlistOffersTick.ts:84-86`), uma oferta com `waitlistOfferOutboxId` e sem `waitlistOfferSentAt` está ainda na fila: o tick não a expira. Quem resolve é o tratador.
- **Tratador em `SENT`:**
  - grava `offer.createdAt = sentAt` e `offer.expiresAt = sentAt + ttlMinutes`;
  - chama `setWaitlistOfferConversationState` com esse `expiresAtIso` e o telefone do `result.jid` (lógica atual das linhas 175–186);
  - grava `waitlistOfferSentAt`, `waitlistOfferLastProvider`, `waitlistOfferLastMessageId`, `waitlistOfferLastJid` e `waitlistOfferLastToPhone`.
- **Tratador em `FAILED` ou `EXPIRED`:** volta a entrada para `WAITING`, com `waitlistOfferLastReason` (o mesmo caminho da falha atual) e limpa `waitlistOfferOutboxId`, para o tick oferecer ao próximo.

**Aviso de "não respondeu":** `kind: 'waitlist_offer_no_reply'`, `dedupeKey: noreply:{entryId}:{slotStartsAtIso}`. Grava `waitlistOfferNoReplyQueuedAt` ao enfileirar; não tem tratador.

- [ ] **Step 1:** Migrar e registrar os tratadores.
- [ ] **Step 2: Verificação manual.**
  1. Cancelar um agendamento com alguém na lista de espera: a oferta chega.
  2. Responder SIM: o fluxo atual confirma.
  3. Repetir sem responder: depois do TTL, chega o aviso de "não respondeu" e a vaga passa para o próximo.
  4. Com o WhatsApp desconectado: a oferta fica na fila, vira `EXPIRED` depois do TTL e a entrada volta para `WAITING` sem envio atrasado.
- [ ] **Step 3:** `npm run typecheck` → PASS.

---

### Tarefa 9: Migrar envios promocionais (prioridade 2)

**Files (Modify):**
- `backend/src/modules/agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick.ts:69`
- `backend/src/modules/avaliacao-marketing/avaliacaoMarketing.worker.ts:180`
- `backend/src/modules/avaliacao-marketing/avaliacaoMarketing.routes.routes.marketing.ts:102`
- `backend/src/modules/whatsapp-outbox/whatsappOutbox.handlers.ts`

**Inativo:** `kind: 'inactive_no_booking'`, `dedupeKey: inactive:{phone}:{lastVisitAt}`. A entrada no `dispatchLog` passa a ser gravada ao enfileirar, quando o status retornado não for `CANCELLED`.

**Marketing:** `kind: 'marketing'`, `metadata: { sendId: job.id }`.
- No worker, o job WhatsApp passa de `sending` para `queued`, sem `sleep(delayMs)` para WhatsApp; o e-mail continua igual.
- O tratador grava `sent` ou `failed` + `lastError` no `avaliacaoSend`.
- `CANCELLED` na hora de enfileirar (descadastro ou limite por cliente) grava `skipped` com o motivo.
- A rota da linha 102 enfileira em vez de enviar.

- [ ] **Step 1:** Migrar e registrar os tratadores.
- [ ] **Step 2:** Conferir com `grep -rn "sendTransactionalWhatsAppText(\|whatsappManager.sendText(" backend/src/modules`. Só podem sobrar: o worker da fila, o dispatcher, as rotas de teste (`provider.ts`, `testagendatemplates.ts`), o bot (`agendaWhatsAppBot.routes.ts`), a caixa de entrada (`agendaWhatsAppInbox.routes.ts`) e o follow-up de 15 min (`agendaWhatsAppAutomation.service.ts:369`).
- [ ] **Step 3: Verificação manual.** Uma campanha de 5 contatos (2 descadastrados) gera 3 linhas `PENDING` e 2 `skipped`; às 22:00 nada sai; às 08:00 as mensagens saem espaçadas.
- [ ] **Step 4:** `npm run typecheck` → PASS.

---

### Tarefa 10: Rotas da fila e status

**Files:**
- Create: `backend/src/modules/whatsapp-outbox/whatsappOutbox.routes.ts` (`registerOutboxRoutes(router: Router)`)
- Modify: `backend/src/modules/whatsapp/whatsapp.routes.ts` (registrar; já protegido por `authorizeRole`)
- Modify: `backend/src/modules/whatsapp/whatsapp.routes.routes.testagendatemplates.ts:194` (`GET /status` ganha `outboxPending: number`)

**Interfaces:**
- Produces (todas sob `/whatsapp`, `companyId` do token):
  - `GET /outbox` → `{ success: true; counts: Record<OutboxStatus, number>; items: Array<{ id; toPhone; kind; priority; status; lastError; notBefore; sentAt; createdAt }> }` (100 mais recentes; `toPhone` mascarado)
  - `POST /outbox/:id/cancel` → `{ success: boolean }` (404 se não for `PENDING` da empresa)
  - `GET /outbox/settings` → `{ success: true; settings: OutboxSettings }`
  - `PUT /outbox/settings` → `{ success: true; settings: OutboxSettings }` (passa por `normalizeOutboxSettings`)

- [ ] **Step 1:** Implementar seguindo o padrão de `registerConnectRoutes`.
- [ ] **Step 2: Verificar.** `npm run typecheck`. Com `curl` autenticado, `GET /api/whatsapp/outbox` retorna as contagens (confirmar o prefixo da API em `routes/index.ts`).

---

### Tarefa 11: Seção "Fila de envio" no painel

**Files:**
- Create: `frontend/src/agenda/services/whatsAppOutbox.service.ts` (`getWhatsAppOutbox`, `cancelWhatsAppOutboxMessage`, `getWhatsAppOutboxSettings`, `saveWhatsAppOutboxSettings`, com `apiCall` igual a `agendaWhatsAppMode.service.ts`)
- Create: `frontend/src/agenda/components/WhatsAppOutboxSection.tsx`
- Modify: `frontend/src/agenda/pages/WhatsAppPage.tsx` (renderizar a seção abaixo da conexão)

- [ ] **Step 1:** Implementar a seção.
  - Contagens por status em chips `ui-status-*`: "Na fila", "Enviadas", "Falharam", "Canceladas", "Expiradas".
  - Lista das últimas 100: telefone mascarado, tipo em português, status, horário, motivo, e botão "Cancelar" nos `PENDING`.
  - Formulário de configuração:
    - espera mínima/máxima em **segundos** (o backend recebe ms);
    - limite por hora e por dia;
    - silêncio de/até em `HH:MM` (o backend recebe minutos);
    - "1 promoção a cada N dias por cliente".
  - Atualizar a cada 15 s enquanto a página estiver aberta.
- [ ] **Step 2: Verificar.** `cd frontend && npx tsc --noEmit` → PASS. Abrir `/agenda/whatsapp`: a seção carrega, o cancelamento some da lista de pendentes e a configuração salva persiste no reload.

---

### Tarefa 12: Aviso de WhatsApp desconectado

**Files:**
- Create: `frontend/src/agenda/components/WhatsAppConnectionBanner.tsx`
- Modify: `frontend/src/agenda/layouts/AgendaLayout.tsx:406` (renderizar ao lado de `<BillingNoticeBanner />`)

- [ ] **Step 1:** Implementar o aviso.
  - Consultar `GET /whatsapp/status` a cada 60 s, com cache de módulo igual a `getBillingStatusCached`.
  - Aparecer só quando o provedor for Baileys e `runtimeState` não for `connected` nem `connecting`.
  - Texto: "WhatsApp desconectado. {outboxPending} mensagens esperando para sair." e botão "Reconectar" levando a `/agenda/whatsapp`, com classe `ui-alert`.
  - Erro ou 403 (usuário sem permissão) → não renderiza nada.
- [ ] **Step 2: Verificar.** `npx tsc --noEmit` → PASS. Desconectar a sessão de teste: o aviso aparece em até 60 s em qualquer página do painel e some ao reconectar.

---

### Tarefa 13: Levantamento das quedas de conexão (sem código)

**Files:**
- Create: `docs/superpowers/specs/2026-12-04-whatsapp-quedas-levantamento.md`

- [ ] **Step 1:** No servidor de produção, extrair dos logs do PM2 (`pm2 logs --lines 100000 --nostream` ou os arquivos em `~/.pm2/logs/`) as linhas `[WhatsAppManager] scheduled reconnect`, `loggedOut` e `statusCode` dos últimos 30 dias.
- [ ] **Step 2:** Tabular por empresa: quantidade de quedas, `statusCode` mais comum, tempo até reconectar e quedas que terminaram em logout.
- [ ] **Step 3:** Escrever o documento com os números e com uma recomendação: mexer ou não em `whatsapp.manager.ts`, e o quê. Nenhuma mudança na reconexão antes do dono do produto ler esse documento.

---

## Próximos planos (escritos quando este terminar)

- **Plano 2:** retorno personalizado + desmarcou com lista de espera vazia (spec 5.3, 5.4). Usa `enqueueWhatsAppMessage` com prioridade 2/1.
- **Plano 3:** cartão fidelidade (spec 5.6).
- **Plano 4:** dia fraco (spec 5.5). Usa a fila e cupons com `validDate`.
- **Bot:** levantamento (spec 5.7), no mesmo formato da Tarefa 13.
