# Kanban de atendimento (fase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** perfil `tatuagem` e quadro de atendimento sobre as conversas do WhatsApp.

**Architecture:** campo `stage` em `AgendaWhatsAppConversation`. Movimentos por agendamento/atendimento são calculados na leitura do quadro (sem gancho nos vários pontos que confirmam agendamento, então nunca derrubam a operação de origem). Reabertura acontece em `appendInboxMessage`.

**Tech Stack:** Express, Prisma 7, React, vitest. Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-07-kanban-atendimento-tattoo-design.md`

## Global Constraints
- Etapas: `novo`, `coletando_dados`, `aguardando_orcamento`, `orcamento_enviado`, `negociando`, `aguardando_sinal`, `agendado`, `em_andamento`, `concluido`, `perdido`.
- Modo de preço: setting `agenda_price_mode` = `{ mode: 'fixo'|'orcamento'|'misto' }`. Padrão `misto` em `tatuagem`, `fixo` nos demais; `barbearia` sempre `fixo`.
- Migração só no banco local (`npx prisma migrate deploy`); nunca `migrate dev`.
- Testes: `npx vitest run src` em `S:\DR\DRAgenda\backend`.

## Review Focus
- Card movido à mão não volta sozinho por um agendamento antigo.
- Empresa em modo `fixo` ou barbearia não acessa o quadro nem o menu.
- Conversa de outra empresa não pode ser movida (404).

---

### Task 1: regras de etapa e modo de preço
**Files:** Create `backend/src/modules/agenda-whatsapp-inbox/kanbanStage.ts`, `kanbanStage.test.ts`
**Produces:** `STAGES`, `type Stage`, `resolvePriceMode(segment, setting): PriceMode`, `stageFromEvents({stage, stageChangedAt, now, bookings:{createdAt,startsAt}[], closedAt: Date[]}): {stage, at} | null`
- [ ] Testes que falham: padrões por segmento; agendamento novo → `agendado`; agendamento anterior à última mudança não move; `aguardando_sinal` + confirmado futuro → `agendado`; atendimento fechado depois → `concluido`.
- [ ] Implementar; testes passam.

### Task 2: schema, serviço e rotas
**Files:** Modify `schema.prisma`, `agendaWhatsAppInbox.service.ts`, `agendaWhatsAppInbox.routes.ts`; Create migration `20261207090000_agenda_conversation_stage`
- [ ] Colunas `stage TEXT NOT NULL DEFAULT 'novo'`, `stageChangedAt TIMESTAMPTZ NOT NULL DEFAULT now()`, `lostReason TEXT`.
- [ ] `appendInboxMessage`: mensagem do cliente em `concluido`/`perdido` volta a `novo`.
- [ ] `GET /whatsapp/kanban` → `{ enabled, mode, cards }`; `PATCH /whatsapp/inbox/conversations/:conversationId/stage` `{ stage, lostReason? }`.
- [ ] `typecheck`, suíte e teste manual das rotas no banco local.

### Task 3: perfil `tatuagem`
**Files:** `backend/src/utils/segment.ts` e todo ponto que lista `barbearia`/`studio` (grep); `frontend/src/agenda/profile/profiles.ts`, `config/menu.ts`, tela de cadastro, `scripts/seed-demo.ts`
- [ ] Tema: reaproveita `barber-theme` (sem CSS novo).
- [ ] Typecheck dos dois lados.

### Task 4: tela e configuração
**Files:** Create `frontend/src/agenda/pages/KanbanPage.tsx`; Modify service do inbox, `router.tsx`, `menu.ts`, `AgendaLayout.tsx`, `ConfiguracoesPage.tsx`, `WhatsAppInboxPage.tsx`
- [ ] Quadro com arrastar nativo e `<select>` por card; clique abre `/painel/conversas?c=<id>`.
- [ ] Menu "Atendimentos" só com modo `orcamento`/`misto`.
- [ ] Seletor de modo em Configurações (oculto em barbearia).
- [ ] Busca por número filtra a lista.
- [ ] `npm run build` e conferência visual local.
