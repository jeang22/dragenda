# Plano 2 — Retorno personalizado e "desmarcou → clientes na época"

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o lembrete de "cliente sumido" passa a sair no intervalo de cada cliente (pelo histórico de atendimentos), e um horário desmarcado sem lista de espera é oferecido a até 3 clientes que estão na época de voltar.

**Architecture:** um módulo novo `backend/src/modules/agenda-retention/` com o cálculo puro do intervalo (testado) e o carregador de perfis a partir de `AgendaAttendance`. A automação `inactiveNoBooking` ganha o modo `history`; `tryOfferFreedBookingSlotToWaitlist` chama o preenchimento automático quando não acha ninguém na lista. Tudo sai pela fila do plano 1.

**Tech Stack:** Express + Prisma + Postgres, vitest, React + Vite.

**Spec:** docs/superpowers/specs/2026-12-04-whatsapp-retencao-fidelidade-design.md (seções 5.3 e 5.4)

## Global Constraints

- Todo envio novo usa `enqueueWhatsAppMessage` (backend/src/modules/whatsapp-outbox). Retorno = prioridade 2; oferta de vaga = prioridade 1.
- Visitas: `AgendaAttendance` com `status = 'closed'`, últimos 12 meses, por telefone normalizado (10/11 dígitos sem 55, como `AgendaTotemBooking.phone`).
- Intervalo: mediana dos intervalos entre as últimas até 6 visitas; exige ≥ 3 visitas; limitado a 7–90 dias. Sem histórico suficiente: dias fixos configurados.
- Dedupe do retorno: `return:{telefone}:{data da última visita}`. Envio a partir das 10:00 da data prevista.
- Não envia: agendamento futuro não cancelado, descadastrado (a fila já cuida em p2), já enviado para a mesma última visita.
- Na época (5.4): data prevista entre 7 dias antes e 3 dias depois do dia da vaga; mesmo serviço da última visita; sem agendamento futuro; não descadastrado; mais atrasado primeiro; vaga a ≥ 2 h; opção ligada no painel; até 3 (configurável).
- Arquivos CRLF continuam CRLF (Edit preserva; não usar `sed -i`).
- Testes: `npx vitest run src` no PowerShell em `S:\DR\DRAgenda\backend`.

## Review Focus

1. Cliente com duas visitas no mesmo dia (atendimento reaberto/duplicado) — conta como uma visita, não gera intervalo 0.
2. Ligar o modo histórico numa barbearia com anos de clientes — não pode disparar promoção para todo mundo atrasado de uma vez (só data prevista nos últimos 2 dias).
3. Cancelamento repetido do mesmo horário — não cria entradas automáticas duplicadas nem entra em laço.
4. Telefone com 55 / sem 55 / com 9º dígito — o mesmo cliente casa entre atendimento, agendamento e descadastro.
5. Cliente que agendou depois de a mensagem entrar na fila — a mensagem é barrada antes de sair.

---

### Task 1: cálculo do intervalo (puro)

**Files:**
- Create: `backend/src/modules/agenda-retention/returnInterval.ts`
- Test: `backend/src/modules/agenda-retention/returnInterval.test.ts`

**Interfaces:**
- Produces:
  - `RETURN_MIN_DAYS = 7`, `RETURN_MAX_DAYS = 90`, `RETURN_MIN_VISITS = 3`, `RETURN_LAST_VISITS = 6`
  - `addDaysToKey(key: string, n: number): string` e `diffDayKeys(a: string, b: string): number` (chaves `AAAA-MM-DD`, aritmética UTC)
  - `computeReturnInterval(visitDayKeys: string[], fallbackDays: number): { days: number; fromHistory: boolean }` (dedup + ordena por dentro)
  - `type VisitRow = { phone: string; dayKey: string; name: string | null; serviceKey: string | null }`
  - `type ReturnProfile = { phone: string; name: string | null; lastVisitKey: string; lastServiceKey: string | null; intervalDays: number; fromHistory: boolean; dueKey: string }`
  - `buildReturnProfiles(rows: VisitRow[], fallbackDays: number): ReturnProfile[]` (última visita define nome e serviço)

- [ ] Testes: mediana ímpar (`['2026-01-01','2026-01-15','2026-02-05']` → gaps 14, 21 → 18 (média dos dois do meio, arredondada)); só últimas 6 visitas; < 3 visitas → fallback e `fromHistory=false`; visitas repetidas no mesmo dia viram uma; clamp 7 e 90; `buildReturnProfiles` usa a última visita para `lastServiceKey`/`name` e `dueKey = lastVisitKey + intervalDays`.
- [ ] Rodar: FAIL (módulo não existe). Implementar. Rodar: PASS.

### Task 2: perfis do banco + configuração nova

**Files:**
- Create: `backend/src/modules/agenda-retention/returnProfiles.service.ts`
- Modify: `agenda-whatsapp-templates/agendaWhatsAppTemplates.service.types.ts`, `.service.shared.ts`, `.service.ts` (normalização)
- Modify: `agenda-whatsapp-bot/agendaWhatsAppBot.service.ts` (exportar `getBookingLink`)
- Modify: `agenda-whatsapp-automation/agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp.ts` (`isAutoTemplateEnabled` aceita a chave nova)

**Interfaces:**
- Produces:
  - `loadReturnProfiles(companyId: string, now: Date, fallbackDays: number): Promise<ReturnProfile[]>` — `AgendaAttendance` closed, `startedAt ≥ now − 365 d`, data = `endedAt ?? startedAt` em chave do fuso do app, serviço = linha `lineType 'base'` (senão a primeira).
  - Config: `inactiveNoBookingMode: 'fixed' | 'history'` (padrão `'fixed'`); `waitlistAutoReturnMax` (padrão 3, 1–10); `templates.waitlistAutoReturnOffer` (padrão "abriu um horário…"); `autoMessagesEnabledByKey.waitlistAutoReturnOffer` (padrão `false`).
- [ ] Verificação: typecheck + smoke (Task 3) lendo perfis reais.

### Task 3: automação no modo histórico

**Files:**
- Modify: `agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick.ts`
- Modify: `whatsapp-outbox/whatsappOutbox.handlers.ts` (precheck `inactive_no_booking`)

**Interfaces:**
- Consumes: `loadReturnProfiles`, `addDaysToKey`, `diffDayKeys`, `getBookingLink`, `hasActiveBookingByPhone`.
- Modo `history`, no máximo uma vez por empresa por dia (Map em memória com a chave do dia; o dedupe da fila cobre reinício): para cada perfil com `dueKey` entre hoje−2 e hoje, sem agendamento ativo → enfileira p2, kind `inactive_no_booking`, dedupe `return:{phone}:{lastVisitKey}`, `notBefore = max(agora, dueKey 10:00 no fuso)`, metadata `{ phone }`. Variáveis: as atuais + `intervalo` + `link_agendamento` (também no modo fixo, que hoje sai com o texto cru).
- Precheck `inactive_no_booking`: barra se `hasActiveBookingByPhone(companyId, toPhone)`.
- [ ] Smoke (`.superpowers/sdd/plano-2/smoke-t3.ts`): 3 atendimentos de 14 em 14 dias com a última há 14 dias → 1 mensagem PENDING com dedupe `return:…` e `notBefore` ≥ 10:00; cliente com agendamento futuro → nenhuma; segunda execução no mesmo dia → nenhuma nova; precheck barra depois de criar agendamento. RED antes, GREEN depois.

### Task 4: desmarcou e a lista está vazia

**Files:**
- Create: `backend/src/modules/agenda-retention/returnDueWaitlist.service.ts`
- Modify: `agenda-waitlist/agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist.part2.ts`

**Interfaces:**
- Produces: `fillWaitlistWithReturnDueClients(params: { companyId: string; startsAt: Date; serviceKey: string; now?: Date }): Promise<number>` (quantas entradas criou).
- Em `tryOffer`, no `no_waitlist_match`: se `isAutoTemplateEnabled(cfg, 'waitlistAutoReturnOffer')` e a vaga começa em ≥ 2 h, chama o preenchimento; se criou ≥ 1, chama `tryOffer` de novo. Laço impossível: o preenchimento não cria nada se já existe entrada automática para o mesmo dia/minuto/serviço.
- Entrada criada: `WAITING`, `day` do slot, janela = minuto do slot, `professionalKey null`, `metadata = { source: 'auto_return_due', slotStartsAt }`; `Customer` achado por `phoneNorm` ou criado com o nome do último atendimento.
- Oferta para entrada automática usa `templates.waitlistAutoReturnOffer`.
- [ ] Smoke (`smoke-t4.ts`): 4 clientes com a mesma época e serviço, 1 fora da época, 1 de outro serviço, 1 descadastrado, 1 com agendamento → 3 entradas na ordem do mais atrasado, a 1ª OFFERED com o texto do modelo novo; segundo cancelamento do mesmo horário não cria mais; vaga a 1 h não cria; opção desligada não cria. RED antes, GREEN depois.

### Task 5: painel

**Files:**
- Modify: `frontend/src/agenda/pages/WhatsAppPage.tsx`, `frontend/src/agenda/services/agendaWhatsAppTemplates.service.ts`
- Modify: `frontend/src/agenda/components/WhatsAppOutboxSection.tsx` (rótulo `inactive_no_booking` = "Lembrete de retorno")

- Cards novos na aba Templates: "Lembrete de retorno" (chave `inactiveNoBooking`, com liga/desliga e variáveis incl. `{{intervalo}}`) e "Vaga para clientes na época" (chave `waitlistAutoReturnOffer`, padrão desligado).
- Card de configuração: modo do retorno (Mesmo prazo para todos | Pelo histórico de cada cliente), dias (rótulo muda no modo histórico: "Clientes com menos de 3 visitas"; ao trocar para histórico com 15, vira 30) e "Oferecer a até N clientes".
- [ ] Verificação: `npx tsc --noEmit -p .` no front + navegador (salvar, recarregar, valores persistem).
