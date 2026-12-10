# Orçamento sob demanda pelo WhatsApp — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bot faz triagem de pedido personalizado (com fotos), dono orça no painel, bot leva o orçamento ao cliente, cobra sinal (nenhum/manual/automático) e agenda a 1ª sessão com o preço e a duração do orçamento.

**Architecture:** Tabela nova `agenda_quotes` com status próprio; o agente WhatsApp ganha um sub-funil "quote" (campos `awaitingField` novos) que roda antes do funil de serviço em empresas `misto`/`orcamento`. Agendamentos de orçamento usam `metadata.durationMinutes` como override de duração (respeitado nos cálculos de conflito e vagas). Sinal automático reaproveita `paymentService` + `PENDING_PAYMENT` + job de expiração, e o webhook do Mercado Pago ganha o ramo `agenda_booking` (hoje ignorado — conserta também o sinal do site).

**Tech Stack:** Express, Prisma 7 (Postgres), zod, vitest (rodar via PowerShell: `npx vitest run <arquivo>` em `backend`), Baileys 7.2.0, React/Vite + Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-10-orcamento-tatuagem-design.md`

## Global Constraints

- Só empresas com `resolvePriceMode(segment, setting)` = `misto` ou `orcamento` e WhatsApp em modo `agent` entram no fluxo. `fixo` (barbearia) não muda.
- Funciona sem chave de IA (perguntas fixas, opções numeradas).
- Dinheiro em centavos (`Int`) no banco; exibir em R$ com vírgula.
- Pix automático usa o gateway da empresa (`paymentService`), nunca a conta da plataforma.
- Fotos nunca públicas: servidas só por rota autenticada da empresa.
- Mensagens em português, tom do bot atual.
- Reserva no automático: 30 min. Lembrete do manual: 24 h.
- Repo público: nada de segredo em código ou commit.

## Review Focus

1. Cliente manda foto **com legenda** durante a triagem → foto guardada **e** legenda tratada como texto da etapa.
2. Empresa sem R2 configurado → triagem segue, foto não salva, dono avisado para ver no WhatsApp; nada quebra.
3. Conversa com telefone com/sem 55 (`558591212124` vs `8591212124`) → orçamento ligado à conversa normalizada; não cria dois orçamentos.
4. Webhook Mercado Pago de pagamento da conta do estúdio → busca com o token do gateway da empresa (o token da plataforma não enxerga o pagamento).
5. Orçamento ativo + lembrete antigo do modo bot ("Conseguiu agendar pelo link?") → lembrete não dispara.

---

### Task 1: Modelo `AgendaQuote` e serviço de dados

**Files:**
- Modify: `backend/prisma/schema.prisma` (novo model + relação em `Company`)
- Create: `backend/prisma/migrations/20261210150000_agenda_quotes/migration.sql`
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.types.ts`
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.service.ts`
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.status.ts`
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.status.test.ts`

**Interfaces:**
- Produces:
  - Prisma `AgendaQuote` (`@@map("agenda_quotes")`): `id`, `companyId`, `conversationId String?`, `phoneNorm String`, `customerName String?`, `status String @default("coletando")`, `description String?`, `sizeCm Int?`, `bodyPart String?`, `firstTattoo Boolean?`, `notes Json @default("[]")` (array de `{at,text}`), `references Json @default("[]")` (array de `{key,mime,at}`), `professionalKey String?`, `totalPriceCents Int?`, `sessions Int?`, `sessionMinutes Int?`, `depositCents Int?`, `messageToCustomer String?`, `sentAt DateTime?`, `history Json @default("[]")`, `depositMode String?` (`none|manual|auto`), `depositStatus String?` (`pendente|pago|expirado|liberado`), `depositPaidAt DateTime?`, `depositPaymentId String?`, `depositProof Json?`, `bookingIds Json @default("[]")`, `createdAt`, `updatedAt`. Índices `[companyId, phoneNorm, status]`, `[companyId, updatedAt]`.
  - `type QuoteStatus = 'coletando'|'aguardando_orcamento'|'enviado'|'negociando'|'aceito'|'aguardando_sinal'|'agendado'|'recusado'|'cancelado'`
  - `OPEN_STATUSES: QuoteStatus[]` = todos menos `agendado|recusado|cancelado`
  - `canResendQuote(status): boolean` — true só para `aguardando_orcamento|enviado|negociando`
  - `stageForQuoteStatus(status): Stage` — `coletando→coletando_dados`, `aguardando_orcamento→aguardando_orcamento`, `enviado→orcamento_enviado`, `negociando→negociando`, `aceito→orcamento_enviado`, `aguardando_sinal→aguardando_sinal`, `agendado→agendado`, `recusado|cancelado→perdido`
  - `getOpenQuote(companyId, phone): Promise<AgendaQuote|null>` (normaliza com `normalizePhone` de `agendaWhatsAppAgent.data`)
  - `getLatestQuoteForPhone(companyId, phone)`, `getQuoteById(companyId, id)`
  - `createQuote({companyId, phone, conversationId?}): Promise<AgendaQuote>`
  - `updateQuote(companyId, id, patch: Partial<...>): Promise<AgendaQuote>`
  - `appendQuoteNote(companyId, id, text)`, `appendQuoteReference(companyId, id, ref: {key,mime})`

- [ ] **Step 1: Write the failing test** — `agendaQuotes.status.test.ts`: `canResendQuote('enviado')===true`, `canResendQuote('aguardando_sinal')===false`, `canResendQuote('agendado')===false`; `stageForQuoteStatus('recusado')==='perdido'`, `stageForQuoteStatus('enviado')==='orcamento_enviado'`; `OPEN_STATUSES` não contém `agendado`.
- [ ] **Step 2: Run** `npx vitest run src/modules/agenda-quotes/agendaQuotes.status.test.ts` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** status helpers, model, migration SQL (escrita à mão no padrão das migrations existentes, `gen_random_uuid()`, `timestamptz(6)`), e o serviço com Prisma.
- [ ] **Step 4: Run** o teste + `npx prisma generate` + `npx tsc --noEmit -p .` — Expected: PASS, sem erro de tipo. Aplicar migration local: `npx prisma migrate deploy` (Postgres local porta 54329).
- [ ] **Step 5: Commit** `feat(orcamento): tabela agenda_quotes e helpers de status`

### Task 2: Duração por agendamento (`metadata.durationMinutes`)

**Files:**
- Modify: `backend/src/modules/agenda-bookings/agendaBookings.service.helpers.ts` (helper novo)
- Modify: `backend/src/modules/agenda-bookings/agendaBookings.service.data.ts:41,79`
- Modify: `backend/src/modules/agenda-bookings/agendaBookings.service.ts` (conflito no reagendamento)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.slots.ts:204-240`
- Modify: `backend/src/modules/public-agenda/publicAgenda.catalog.ts` / `publicAgenda.routes.catalog.ts` (onde vagas consideram duração de bookings existentes)
- Modify: `backend/src/modules/agenda-bookings/agendaBookings.service.types.ts` (`durationMinutesOverride?: number | null` em `CreateAgendaBookingParams`)
- Test: `backend/src/modules/agenda-bookings/bookingDuration.test.ts`

**Interfaces:**
- Produces:
  - `bookingDurationMinutes(row: { serviceKey: string|null; metadata?: unknown }, serviceDurationMap: Map<string, number>, fallback = 30): number` — usa `metadata.durationMinutes` (inteiro 5–720) se presente, senão o mapa, senão fallback.
  - `createAgendaBooking({..., durationMinutesOverride})` grava `metadata.durationMinutes` e usa no `endsAt` do novo agendamento.

- [ ] **Step 1: Failing test** — `bookingDurationMinutes({serviceKey:'a', metadata:{durationMinutes:150}}, new Map([['a',30]]))===150`; sem metadata → 30 do mapa; `durationMinutes: 'x'` → mapa; `durationMinutes: 9999` → mapa.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** helper e troque todo cálculo de duração de booking **existente** pelos arquivos listados (grep `normalizeDurationMinutes\|serviceDurationMap\|svc?.durationMinutes` para não esquecer nenhum; os `select` precisam incluir `metadata`).
- [ ] **Step 4: Run** teste + suíte `npx vitest run src` — PASS.
- [ ] **Step 5: Commit** `feat(agenda): duração por agendamento via metadata.durationMinutes`

### Task 3: Configuração do sinal e Quadro pelo orçamento

**Files:**
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.settings.ts`
- Modify: `backend/src/modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.service.ts:298-340` (`listKanbanCards`)
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.settings.test.ts`

**Interfaces:**
- Produces:
  - Setting key `agenda_quote_deposit`, valor `{ enabled: boolean; valueType: 'fixed'|'percent'; value: number; mode: 'manual'|'auto'; pixKey?: string }`
  - `normalizeDepositSettings(raw: unknown): DepositSettings` (default `{enabled:false,valueType:'fixed',value:0,mode:'manual'}`; percent limitado 1–100; value ≥ 0)
  - `getDepositSettings(companyId): Promise<DepositSettings>` (via `getSettingValue` de `agenda-config/agendaConfig.routes.normalizeGoogleReview`)
  - `suggestDepositCents(settings, totalPriceCents): number` (0 se desligado; percent arredonda para baixo em centavos)
  - `listKanbanCards`: quando a conversa tem orçamento (o mais recente por `conversationId` ou `phoneNorm`), `stage = stageForQuoteStatus(quote.status)` a menos que a conversa tenha `stageChangedAt` posterior ao `quote.updatedAt` (mudança manual vence). Card ganha `quote?: { id, status, totalPriceCents, sessions }`.

- [ ] **Step 1: Failing test** — `normalizeDepositSettings(null).enabled===false`; `normalizeDepositSettings({enabled:true,valueType:'percent',value:250}).value===100`; `suggestDepositCents({enabled:true,valueType:'percent',value:20,mode:'manual'}, 45000)===9000`; fixo `{value:100}` → `10000`; desligado → 0.
- [ ] **Step 2: Run** — FAIL. **Step 3:** implementar. **Step 4:** teste + suíte PASS.
- [ ] **Step 5: Commit** `feat(orcamento): configuração de sinal e etapa do quadro pelo orçamento`

### Task 4: Triagem no bot

**Files:**
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.parse.ts`
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.messages.ts`
- Create: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.quote.ts`
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.types.ts` (`awaitingField` += `'quote_kind'|'quote_description'|'quote_size'|'quote_body'|'quote_refs'|'quote_first'|'quote_reply'`; `data.quoteId?: string|null`)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.service.ts` (chamar `handleQuoteFlow` depois dos handlers de `existing_booking/*` e antes de `handleServicePricing`)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.state.ts` (`armBotFollowUp15mIfNeeded` não arma / o disparo não envia se houver orçamento aberto)
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.parse.test.ts`

**Interfaces:**
- Consumes: Task 1 (`getOpenQuote`, `createQuote`, `updateQuote`, `appendQuoteNote`), `resolvePriceMode` + `PRICE_MODE_SETTING_KEY` (kanbanStage.ts), `notifyAdminWhatsAppHandoffRequested` (whatsappSessionHealth.service — ou função irmã nova `notifyAdminQuoteReady(companyId, {customerPhone, summary, link})` no mesmo arquivo, mesmo destino).
- Produces:
  - `parseSizeCm(text): number|null` ("12cm", "12 cm", "uns 12 centímetros", "palmo"→null)
  - `parseBodyPart(text): string|null` (lista: antebraço, braço, ombro, costas, peito, costela, perna, coxa, panturrilha, tornozelo, pé, mão, dedo, pescoço, nuca, nádega, barriga, quadril, clavícula; retorna o termo encontrado, com lado se houver "esquerdo/direito/interno/externo")
  - `parseQuoteKind(text): 'flash'|'custom'|null` ("1", "flash", "catálogo" → flash; "2", "personalizada", "exclusiva", "minha ideia" → custom)
  - `parseYesNo(text): boolean|null` (reusar `detectYes/detectNo` de intents)
  - `handleQuoteFlow(ctx): Promise<AgendaWhatsAppAgentResult|null>` — ctx igual aos outros handlers (`{ state, text, companyId, phone, logOutgoing, services }`)
  - Mensagens em `agendaQuotes.messages.ts`: `askKind()`, `askDescription()`, `askSize()`, `askBodyPart()`, `askReferences()`, `askFirstTattoo()`, `sentToArtist()`, `stillWithArtist()`, `ownerSummary(quote, link)`

Regras do `handleQuoteFlow`:
1. Sai (`null`) se price mode é `fixo`.
2. Se há orçamento aberto em `aguardando_orcamento|enviado|negociando|aguardando_sinal` e não há `awaitingField` de quote: grava a mensagem como nota e responde `stillWithArtist()` (exceto `quote_reply`, ver Task 6). Pedido de humano já é tratado antes (detectHandoff).
3. Sem orçamento: em `orcamento` cria orçamento e pergunta descrição; em `misto`, se o texto não cita um serviço pelo nome exato (`services.some(s => normalize(text).includes(normalize(s.name)))`), pergunta `askKind()` (`awaitingField='quote_kind'`). Flash → limpa `awaitingField` e retorna `null` (funil normal). Custom → cria orçamento.
4. Coleta em ordem descrição → tamanho → local → referências → primeira tattoo, **pulando** campos já extraídos de qualquer mensagem (`parseSizeCm`, `parseBodyPart` aplicados a toda mensagem da triagem). Em `quote_refs`, "pronto"/"não tenho"/"sem" avança; texto qualquer vira nota.
5. Ao completar: `status='aguardando_orcamento'`, notifica dono com `ownerSummary` + link `${PUBLIC_APP_URL}/painel/conversas?c=<conversationId>`, responde `sentToArtist()`, limpa `awaitingField`.

- [ ] **Step 1: Failing test** — `parseSizeCm('uns 12cm')===12`, `parseSizeCm('12 centímetros')===12`, `parseSizeCm('grande')===null`; `parseBodyPart('antebraço interno esquerdo')` contém `'antebraço'`; `parseQuoteKind('2')==='custom'`, `parseQuoteKind('flash')==='flash'`, `parseQuoteKind('oi')===null`.
- [ ] **Step 2: Run** — FAIL. **Step 3:** implementar parse, mensagens, handler e o encaixe no service. **Step 4:** teste + suíte PASS.
- [ ] **Step 5: Commit** `feat(orcamento): triagem de pedido personalizado no bot`

### Task 5: Fotos de referência (WhatsApp → R2 → painel)

**Files:**
- Modify: `backend/src/modules/whatsapp/whatsapp.manager.ts:1411-1456` (baixar imagem quando `imageMessage`)
- Modify: `backend/src/modules/whatsapp/whatsappInboundDispatcher.service.ts` (`DispatchInboundInput.image?: { buffer: Buffer; mime: string }`)
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.media.ts`
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.routes.ts` (montado em `routes/index.ts` sob `/agenda`, autenticado como as rotas do inbox)
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.media.test.ts`

**Interfaces:**
- Consumes: Task 1 (`getOpenQuote`, `appendQuoteReference`), `uploadBuffer`/`getObject` (`utils/r2Client`), `getCompanyR2Account` (`services/r2Router.service`), Baileys `downloadMediaMessage(msg, 'buffer', {})` via `this.loadBaileys()`.
- Produces:
  - `storeQuoteReference({ companyId, phone, buffer, mime, upload? }): Promise<'stored'|'no_quote'|'no_storage'>` — `upload` injetável para teste; tamanho máx 8 MB; só `image/*`.
  - `GET /api/agenda/quotes/:id/references/:index` — stream do R2 com `Content-Type` salvo; 404 se índice fora.
  - Dispatcher: com imagem e orçamento aberto (`coletando|aguardando_orcamento|negociando`), chama `storeQuoteReference` antes do resto; se a mensagem não tem texto, responde "Recebi a referência 👍" (em `quote_refs`: "Recebi! Pode mandar mais ou dizer *pronto*"); se tem legenda, segue o fluxo normal com a legenda. `no_storage` → nota no orçamento "Cliente enviou imagem (ver no WhatsApp)". Sem orçamento aberto: comportamento atual inalterado.

- [ ] **Step 1: Failing test** — `storeQuoteReference` com `upload` fake e orçamento fake: retorna `'stored'` e chama `appendQuoteReference` com a chave retornada; `mime:'application/pdf'` → não chama upload; upload lançando erro de config → `'no_storage'`. (Mock de `getOpenQuote`/`appendQuoteReference` via `vi.mock`.)
- [ ] **Step 2: Run** — FAIL. **Step 3:** implementar. **Step 4:** teste + suíte PASS + `tsc`.
- [ ] **Step 5: Commit** `feat(orcamento): fotos de referência salvas no orçamento`

### Task 6: Orçamento pelo painel e resposta do cliente

**Files:**
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.routes.ts`
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.messages.ts` (`quoteOffer(quote, professionalLabel)`, `quoteDeclinedReply()`, `quoteNegotiatingReply()`)
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.quote.ts` (`quote_reply`)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.parse.ts` (`parseQuoteReply`)
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.parse.test.ts`, `backend/src/modules/agenda-quotes/agendaQuotes.messages.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/agenda/quotes/by-conversation/:conversationId` → `{ quote|null, depositSettings, suggestedDepositCents }`
  - `POST /api/agenda/quotes/:id/send` body zod `{ professionalKey: string; totalPriceCents: int>0; sessions: int 1–20; sessionMinutes: int 15–720; depositCents: int≥0; messageToCustomer?: string≤500 }` → 409 se `!canResendQuote(status)`; empurra versão anterior para `history`; grava; `status='enviado'`; envia `quoteOffer` via `whatsappManager.sendText` + `appendInboxMessage(source:'human')`; salva estado do agente com `awaitingField='quote_reply'`, `quoteId`.
  - `parseQuoteReply(text): 'accept'|'negotiate'|'decline'|null` — "1"/sim/bora/fechado/quero agendar → accept; "2"/caro/desconto/valor/menos → negotiate; "3"/não/desisto/deixa → decline.
  - `quoteOffer` termina com as opções `1️⃣ Quero agendar  2️⃣ Quero conversar sobre o valor  3️⃣ Não quero`; mostra valor, sessões ("2 sessões de 2h30"), sinal se > 0.
  - `quote_reply`: accept → `status='aceito'`, entra no agendamento (Task 7); negotiate → `status='negociando'`, nota, avisa dono, responde `quoteNegotiatingReply()`; decline → `status='recusado'`, conversa `stage='perdido'` com `lostReason` = texto do cliente, responde `quoteDeclinedReply()`; null → repete opções.

- [ ] **Step 1: Failing tests** — `parseQuoteReply('1')==='accept'`, `('tá caro')==='negotiate'`, `('não quero mais')==='decline'`, `('hmm')===null`; `quoteOffer({totalPriceCents:45000,sessions:2,sessionMinutes:150,depositCents:10000}, 'Nina')` contém `R$ 450,00`, `2 sessões`, `2h30`, `R$ 100,00`, `1️⃣`.
- [ ] **Step 2: Run** — FAIL. **Step 3:** implementar rotas (role `canWrite` como no inbox), mensagens e handler. **Step 4:** PASS + suíte.
- [ ] **Step 5: Commit** `feat(orcamento): envio do orçamento pelo painel e resposta do cliente`

### Task 7: Agendamento da 1ª sessão e sinal

**Files:**
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.quote.ts`
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.confirming.ts` (ramo de orçamento)
- Create: `backend/src/modules/agenda-quotes/agendaQuotes.deposit.ts`
- Modify: `backend/src/services/mercado-pago-webhook.service.ts` (ramo `agenda_booking`)
- Modify: `backend/src/modules/public-agenda/agendaPendingPaymentExpiry.service.ts` (avisar o bot ao expirar booking com `metadata.quoteId`)
- Modify: `backend/src/modules/agenda-quotes/agendaQuotes.routes.ts` (`deposit-received`, `release`, `sessions`)
- Modify: scheduler existente (onde `expirePendingAgendaPaymentsTick` é agendado) para `remindPendingManualDepositsTick`
- Test: `backend/src/modules/agenda-quotes/agendaQuotes.deposit.test.ts`

**Interfaces:**
- Consumes: Task 2 (`durationMinutesOverride`), Task 3 (`getDepositSettings`), Task 6 (`quoteId` no estado), `paymentService.createPayment` (como em `publicAgenda.routes.bookingCreate.ts:164-195`), `paymentService.getPaymentStatus(id, provider, companyId)`.
- Produces:
  - Aceite: estado recebe `serviceKey=null`, `serviceLabel='Sessão 1 – <descrição curta>'`, `professionalKey`/`professionalLabel` do orçamento, e um `quoteService: { id:'__quote__', name, durationMinutes: sessionMinutes }` usado no lugar de `selectedService` para `handleAskDate`/`handleTimePick` (funil Data → Horário; profissional já fixo). Nome/senha/confirmação como hoje.
  - `createAgendaBooking` para orçamento: `durationMinutesOverride: sessionMinutes`, `metadata: { quoteId, session: 1, sessions, priceCents: totalPriceCents, depositCents }`, `statusOverride`: sem sinal → padrão; `auto` → `'PENDING_PAYMENT'`; `manual` → `'AWAITING_DEPOSIT'`. Quote: `bookingIds` += id, `status` = `agendado` (sem sinal) ou `aguardando_sinal`, `depositMode`, `depositStatus='pendente'`.
  - `startAutoDeposit({companyId, quote, bookingId, phone, customerName}): Promise<{ pixCopyPaste: string } | { error: string }>` — `paymentService.createPayment` com `metadata.kind='agenda_booking'`, `bookingId`, `quoteId`; grava `metadata.payment` no booking como o site faz. Erro de gateway → booking fica `AWAITING_DEPOSIT` (manual) e dono avisado.
  - `confirmQuoteDeposit({companyId, bookingId, paymentId?, origin:'webhook'|'owner'})` — booking `CONFIRMED`, quote `agendado` + `depositStatus='pago'`, `depositPaidAt`, envia confirmação ao cliente (template `bookingConfirmation`). Idempotente.
  - `releaseQuoteDeposit({companyId, bookingId, reason})` — booking `CANCELLED`, quote `depositStatus='liberado'|'expirado'`, `status='aceito'` (pode escolher outro horário), mensagem ao cliente oferecendo novo horário.
  - Webhook: para `metadata.kind==='agenda_booking'` (ou `external_reference` de booking): se o fetch com token da plataforma falhar, buscar com `paymentService.getPaymentStatus(paymentId, 'mercado_pago', companyId)`; aprovado → booking `CONFIRMED`; se `metadata.quoteId` → `confirmQuoteDeposit`, senão `sendPublicAgendaBookingConfirmations` (conserta o site).
  - Expiração: TTL 30 min para bookings com `metadata.quoteId` (os do site seguem o TTL atual); após cancelar, `releaseQuoteDeposit(..., 'expirado')`.
  - Manual: bot manda `pixKey` e pede comprovante; texto/imagem do cliente com orçamento `aguardando_sinal` vira `depositProof` + aviso ao dono. `POST /api/agenda/quotes/:id/deposit-received` → `confirmQuoteDeposit(origin:'owner')`; `POST /api/agenda/quotes/:id/release` → `releaseQuoteDeposit`. `remindPendingManualDepositsTick`: `AWAITING_DEPOSIT` há > 24 h e sem `metadata.depositReminderAt` → avisa dono uma vez.
  - `POST /api/agenda/quotes/:id/sessions` body `{ startsAt: ISO }` → `createAgendaBooking` com `session: n+1`, duração do orçamento, sem sinal, status padrão.

  - Status novo `AWAITING_DEPOSIT`: grep os filtros de status de booking (`status: { notIn`, `'CANCELLED'`, `PENDING_PAYMENT`) e garanta que ele **ocupa a vaga** (conflito, vagas do bot e do site) e aparece na agenda do painel como pendente, igual a `PENDING_PAYMENT`.

- [ ] **Step 1: Failing tests** — `confirmQuoteDeposit` chamado duas vezes atualiza uma vez e envia uma mensagem (mocks de prisma via `vi.mock` no padrão dos testes existentes); `releaseQuoteDeposit` volta quote para `aceito`; função pura `depositStatusOverride('auto')==='PENDING_PAYMENT'`, `('manual')==='AWAITING_DEPOSIT'`, `('none')===null`.
- [ ] **Step 2: Run** — FAIL. **Step 3:** implementar. **Step 4:** PASS + suíte + `tsc`.
- [ ] **Step 5: Commit** `feat(orcamento): agendamento da 1ª sessão, sinal manual/automático e webhook de agendamento`

### Task 8: Painel — orçamento na conversa e configuração do sinal

**Files:**
- Create: `frontend/src/agenda/services/agendaQuotes.service.ts`
- Create: `frontend/src/agenda/components/QuotePanel.tsx`
- Create: `frontend/src/agenda/components/QuoteDepositCard.tsx`
- Modify: `frontend/src/agenda/pages/WhatsAppInboxPage.tsx` (painel ao lado/abaixo da conversa selecionada)
- Modify: `frontend/src/agenda/pages/ConfiguracoesPage.tsx` (card junto do `PriceModeCard`, só quando price mode ≠ fixo)
- Modify: `frontend/src/agenda/pages/KanbanPage.tsx` (chip com valor do orçamento quando `card.quote`)

**Interfaces:**
- Consumes: rotas das Tasks 5–7; `companySettingUpsert('agenda_quote_deposit', ...)` (mesmo padrão de `PriceModeCard`); lista de profissionais (`agendaProfessionals.service.ts`).
- Produces:
  - `QuotePanel({ conversationId })`: mostra triagem (descrição, tamanho, local, primeira tattoo, notas), miniaturas das referências (`<img src>` da rota autenticada — usar `fetch` com token e `URL.createObjectURL`, já que `<img>` não manda header), formulário (profissional, valor R$, sessões, duração h:mm, sinal R$ pré-preenchido com `suggestedDepositCents`, mensagem), botão "Enviar orçamento" (desabilitado quando `!canResend`), e conforme status: "Sinal recebido", "Liberar vaga", "Agendar próxima sessão" (data/hora → `POST sessions`), comprovante se houver.
  - `QuoteDepositCard`: cobrar sinal (toggle), tipo fixo/percentual, valor, modo manual/automático (automático desabilitado com aviso e link para `Pagamentos` quando a empresa não tem gateway ativo — checar via endpoint existente de gateways ou mostrar só o aviso), chave Pix (obrigatória no manual).
  - Valores em BR (`1.234,56`) — reusar o parser BR já usado nas páginas admin.

- [ ] **Step 1:** implementar serviço + componentes seguindo o design system (`frontend` usa `@studiotime/design-system` e Tailwind; ver memória "Design system tokens").
- [ ] **Step 2: Run** `npm run build` em `frontend` — Expected: sem erro de tipo.
- [ ] **Step 3:** verificar no navegador local (agent-browser) a conversa da `teste-tatuagem` com um orçamento seed: painel aparece, envio funciona contra o backend local.
- [ ] **Step 4: Commit** `feat(orcamento): painel de orçamento e configuração de sinal`

### Task 9: Simulação ponta a ponta (produção, após deploy autorizado)

- [ ] Deploy (backend dist + `npm ci` + `npx prisma generate` + `npx prisma migrate deploy` + frontend) **somente com autorização do usuário**.
- [ ] Rodar a conversa com o celular de teste (scratchpad `wa7`/`say.sh`): pedido personalizado → triagem com foto → painel envia orçamento → cliente negocia → novo orçamento → aceita → escolhe horário → sinal manual → "Sinal recebido" → confirmado; repetir com sinal desligado. Conferir Quadro em cada etapa.
