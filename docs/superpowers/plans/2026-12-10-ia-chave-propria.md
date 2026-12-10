# IA com chave própria (Groq / Gemini) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Empresa escolhe Groq ou Gemini, cola as próprias chaves (com router entre elas) e o bot usa a IA só para reescrever a mensagem do cliente num texto canônico que as regras já entendem.

**Architecture:** `ai_settings` (provider + chaves cifradas) por empresa → `aiClient` (formato OpenAI chat completions, router de chaves em memória) → `agendaWhatsAppAgent.ai.ts` extrai campos e monta texto canônico → `handleAgendaWhatsAppIncomingMessage` troca o texto antes das regras. Falha = texto original.

**Tech Stack:** Express, Prisma (`companySetting`), axios, zod, vitest, React (ConfiguracoesPage).

**Spec:** `docs/superpowers/specs/2026-12-10-ia-chave-propria-design.md`

## Global Constraints
- Endpoints: Groq `https://api.groq.com/openai/v1/chat/completions`; Gemini `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`. Auth `Authorization: Bearer <key>`.
- Modelos, do melhor para o pior (Llama no Groq virou Enterprise; lista grátis atual): Groq `['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']`; Gemini `['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']`.
- **Router (regra do usuário):** limite é por par chave+modelo. Ordem fixa: melhor modelo com chave 1, chave 2, …; esgotou todas as chaves daquele modelo → próximo modelo, chave 1, chave 2, … Sem rodízio. 429 → pausa só o par (chave, modelo) por `retry-after` ou 60 s; 401/403 → pausa a chave em todos os modelos por 1 h; 404 (modelo indisponível) → pausa o modelo em todas as chaves por 24 h; rede/5xx/JSON inválido → tenta o próximo par sem pausar.
- Sem chave global/superadmin como reserva.
- Timeout por chamada da IA no bot: 6000 ms.
- Chaves nunca voltam abertas para o frontend (máscara `••••` + 4 últimos caracteres).
- Cifra: AES-256-GCM, chave = sha256(`SETTINGS_ENCRYPTION_KEY` || `JWT_SECRET`).
- Nunca chamar a IA com `awaitingField` em `name`, `password`, `confirm_name`, `multi_service_attendee_names`.
- Textos de UI em português, seguindo o design system existente da aba.

## Review Focus
- Empresa sem `ai_settings` ou `provider: 'none'`: bot idêntico ao atual, zero chamadas HTTP.
- Todas as chaves em pausa (429/401): resposta vem das regras, sem esperar timeout.
- Salvar com chaves mascaradas reenviadas pelo frontend preserva as chaves antigas (não grava `••••`).
- IA devolve serviço/profissional fora da lista: ignorado (não vai para o texto canônico).
- Mensagem só "sim"/"não"/número: não gasta chamada de IA.

---

### Task 1: Cifra de segredos

**Files:**
- Create: `backend/src/infra/secretBox.ts`
- Test: `backend/src/infra/secretBox.test.ts`

**Interfaces:**
- Produces: `sealSecret(plain: string): string` (formato `v1:<iv b64>:<tag b64>:<data b64>`), `openSecret(sealed: string): string | null` (null se corrompido/outra chave; texto sem prefixo `v1:` volta como está, para dados legados).

- [ ] Test: `openSecret(sealSecret('gsk_abc'))` → `'gsk_abc'`; dois `sealSecret` do mesmo texto diferem; `openSecret('v1:x:y:z')` → `null`; `openSecret('plain')` → `'plain'`.
- [ ] Run `npx vitest run src/infra/secretBox` → FAIL (módulo não existe).
- [ ] Implement com `node:crypto` (`createCipheriv('aes-256-gcm')`, IV 12 bytes).
- [ ] Run → PASS. Commit.

### Task 2: Configuração e cliente de IA com router de chaves

**Files:**
- Create: `backend/src/services/ai/aiSettings.ts`, `backend/src/services/ai/aiClient.ts`
- Test: `backend/src/services/ai/aiClient.test.ts`, `backend/src/services/ai/aiSettings.test.ts`
- Delete: `backend/src/services/groqChat.service.ts`, `backend/src/services/groqSettings.ts`

**Interfaces:**
- Consumes: `sealSecret`, `openSecret`.
- Produces:
  - `type AiProvider = 'none' | 'groq' | 'gemini'`
  - `AI_SETTINGS_KEY = 'ai_settings'`
  - `loadAiSettings(companyId): Promise<{ provider: AiProvider; apiKeys: string[] }>` (chaves abertas)
  - `saveAiSettings(companyId, input: { provider: AiProvider; apiKeys: string[] }): Promise<void>` — entrada mascarada (`••••xxxx`) na posição i reaproveita a chave antiga com mesmos 4 últimos chars; cifra antes de gravar.
  - `maskKey(key: string): string` → `'••••' + últimos 4`.
  - `callAiJson<T>({ companyId, provider, apiKeys, system, user, schema, timeoutMs }): Promise<T>` — lança `AiUnavailableError` quando não há chave utilizável.
  - `testAiKeys(provider, apiKeys): Promise<Array<{ key: string /*mascarada*/; ok: boolean; error?: string }>>`
  - `getAiStatus(companyId): { lastError: string | null; lastErrorAt: string | null; pausedKeys: number }`
  - Router (interno, exportado para teste): `buildAttemptOrder(companyId, provider, keys, now): Array<{ model: string; keyIndex: number }>` — modelo por modelo (melhor primeiro), chave por chave dentro dele, sem os pares em pausa.

- [ ] Tests (axios mockado com `vi.mock('axios')`):
  - sem erro: toda chamada usa melhor modelo + chave 0.
  - 429 em (melhor, chave 0) → mesma chamada usa (melhor, chave 1); próxima chamada vai direto para (melhor, chave 1).
  - 429 em (melhor, chave 0) e (melhor, chave 1) → usa (2º modelo, chave 0).
  - 404 no melhor modelo → pula o modelo para todas as chaves.
  - 401 → chave em pausa 1 h; `getAiStatus` mostra `lastError` e `pausedKeys: 1`.
  - todas em pausa → `AiUnavailableError` sem chamar axios.
  - Gemini usa a URL do Gemini e modelo `gemini-3.8-flash`.
  - JSON fora do schema → tenta próximo modelo/chave; esgotou → lança.
  - `saveAiSettings` com `['••••abcd']` mantém a chave antiga que termina em `abcd`; nada gravado em texto aberto.
- [ ] Run → FAIL. Implement (reaproveitar `extractJsonFromText` e a lógica de `isRetriable` do `groqChat.service.ts` antes de apagá-lo; usar `recordAiUsage` com `provider`). Run → PASS.
- [ ] `npx tsc --noEmit -p .` limpo. Commit.

### Task 3: Rotas da IA

**Files:**
- Create: `backend/src/modules/company-settings/aiSettings.routes.ts` (montar onde `companySettings.routes` é montado, em `/api/company/ai`)
- Modify: `backend/src/modules/company-settings/companySettings.routes.ts` (remover casos `groq_settings`: `maskGroqSettings`, `mergeGroqSettings`)
- Test: `backend/src/modules/company-settings/aiSettings.routes.test.ts` (supertest se já usado no repo; senão testar handlers)

**Interfaces:**
- `GET /api/company/ai` → `{ provider, apiKeys: string[] /*mascaradas*/, status: getAiStatus() }`
- `PUT /api/company/ai` body `{ provider, apiKeys }` → mesmo formato do GET. Só papéis admin (mesma regra de `canWrite` para segredos). `provider !== 'none'` exige ≥1 chave.
- `POST /api/company/ai/test` body `{ provider, apiKeys? }` → `testAiKeys` (chaves mascaradas resolvem para as salvas).

- [ ] Test: GET nunca devolve chave aberta; PUT de `company_operator` → 403; PUT `groq` sem chave → 400. Run FAIL → implement → PASS. Commit.

### Task 4: IA no bot (texto canônico)

**Files:**
- Create: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.ai.ts`
- Modify: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.service.ts` (após o bloco de handoff em andamento e os quick paths de waitlist/lembrete, só no modo `agent`)
- Test: `backend/src/modules/agenda-whatsapp-agent/agendaWhatsAppAgent.ai.test.ts`

**Interfaces:**
- `aiExtractionSchema` (zod): `{ intent: 'book'|'cancel'|'reschedule'|'price'|'services_list'|'handoff'|'yes'|'no'|'other', service: string|null, professional: string|null /* nome da lista ou 'any' */, date: string|null /* YYYY-MM-DD */, time: string|null /* HH:MM */ }`
- `toCanonicalText(x, ctx: { services: string[]; professionals: string[] }): string | null`
- `rewriteWithAi({ companyId, text, awaitingField, lastBotMessage }): Promise<string>` — devolve texto canônico ou o original.

Regras de `toCanonicalText` (decididas aqui):
- `yes` → `'sim'`; `no` → `'não'`; `handoff` → `'quero falar com um atendente'`; `cancel` → `'quero cancelar'`; `reschedule` → `'quero remarcar'`; `services_list` → `'lista de serviços'`; `price` → `'quanto custa ' + service` (sem serviço: `'quanto custa'`).
- `book`/`other`: junta, nessa ordem, só o que existir: serviço (só se estiver em `ctx.services`, comparação sem acento/caixa, usa o nome da lista), profissional (`'any'` → `'qualquer um'`; nome só se estiver em `ctx.professionals`), data como `DD/MM/YYYY`, hora `HH:MM`. Nada → `null`.
- `rewriteWithAi` pula a IA (devolve original) quando: provider `none`/sem chave; `awaitingField` proibido (Global Constraints); `detectYes(text) || detectNo(text)`; `/^\s*\d{1,2}\s*$/`; erro/timeout/`AiUnavailableError`.
- Prompt de sistema: data de hoje (fuso do app), lista de serviços e profissionais, última mensagem do bot, "responda só JSON no schema; não invente serviço fora da lista".

- [ ] Tests de `toCanonicalText`: book completo → `'Corte masculino Diego Tesoura 12/12/2026 15:00'`; serviço fora da lista ignorado; `any` → `'qualquer um'`; `yes` → `'sim'`; tudo nulo → `null`.
- [ ] Tests de `rewriteWithAi` (mock de `callAiJson`/`loadAiSettings`): provider none → original sem chamar; `awaitingField: 'password'` → original sem chamar; erro → original; sucesso → canônico.
- [ ] Run FAIL → implement → PASS → suíte inteira `npx vitest run src` verde. Commit.

### Task 5: Aba IA no painel

**Files:**
- Modify: `frontend/src/agenda/pages/ConfiguracoesPage.tsx` (aba `ia`), `frontend/src/agenda/pages/ConfiguracoesPage.types.tsx` (`GroqCompanyConfig` → `AiCompanyConfig { provider; apiKeysText }`)

- [ ] Aba IA: seletor Nenhuma / Groq / Gemini; textarea "uma chave por linha" (mostra mascaradas); link de onde pegar chave (console.groq.com/keys, aistudio.google.com/apikey); botão **Testar chaves** (lista ok/erro por chave); aviso amarelo quando `status.lastError`. Sub do menu: `'Groq ou Gemini'`.
- [ ] Usa `/api/company/ai` (GET/PUT/POST test). `npx tsc --noEmit` e `npm run build` no frontend limpos.
- [ ] Verificar no navegador (porta 5174, login demo-barber): salvar, recarregar (chaves mascaradas), testar chave inválida mostra erro. Commit.

### Task 6: Fechamento
- [ ] Adicionar `SETTINGS_ENCRYPTION_KEY=` com comentário em `backend/.env.example`.
- [ ] Probe local no modo `agent` com chave real (se o usuário fornecer) ou registrar que não foi testado com provedor real.
- [ ] Suíte backend verde; commit.
