# Plano 3 — Cartão fidelidade virtual

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** carimbo por atendimento fechado, recompensa (serviço grátis) usada no fechamento do atendimento, cartão na área do cliente do site.

**Architecture:** módulo `backend/src/modules/agenda-loyalty/` com cálculo puro do saldo (testado), serviço (config `agenda_loyalty` + saldo por telefone a partir de `AgendaAttendance`), rotas do painel e rota pública. Resgate em tabela nova `AgendaLoyaltyRedemption`, gravado dentro da transação do fechamento.

**Spec:** docs/superpowers/specs/2026-12-04-whatsapp-retencao-fidelidade-design.md (5.6)

## Global Constraints
- Config `agenda_loyalty`: `enabled`, `enabledAt` (definido ao ligar), `stampsRequired` (padrão 10, 2–50), `eligibleServiceKeys` (vazio = todos), `rewardServiceKey`, `allowCouponWithLoyalty` (padrão false).
- Carimbo: 1 por atendimento `closed` com serviço base elegível e fim depois de `enabledAt`; atendimento que usou a recompensa (`metadata.discount.type = 'loyalty'`) não ganha carimbo. Cliente = telefone normalizado.
- Saldo = carimbos − soma de `stampsUsed`. Recompensa disponível com saldo ≥ `stampsRequired`.
- Desconto: preço do serviço de recompensa, até o valor do serviço base; produtos não entram. Cupom junto só com `allowCouponWithLoyalty`; o % incide sobre o que sobrou.
- Não existe reabertura de atendimento no sistema hoje: nada a desfazer.
- Migração: `prisma migrate dev --create-only`, tirar DROP INDEX gerados, aplicar com `migrate deploy`.

## Review Focus
1. Dois fechamentos simultâneos usando a mesma recompensa — o segundo não pode passar com saldo já gasto.
2. Telefone com/sem 55 entre atendimento e conta do site.
3. Serviço de recompensa mais caro que o serviço base — desconto limitado ao base.
4. Fechamento que falha depois do resgate (estoque) — o resgate não pode ficar gravado.
5. Ligar, desligar e religar — `enabledAt` não pode zerar carimbos sem querer (só define na primeira vez que liga).

### Task 1: cálculo puro + testes
`agenda-loyalty/loyalty.ts`: `normalizeLoyaltySettings(raw)`, `computeLoyaltyCard(input: { settings; attendances: { id; endedAt: Date; baseServiceKey: string | null; usedReward: boolean }[]; stampsUsed: number }) → { stamps; balance; available; stampDates: string[]; remaining }`. Testes: elegíveis, antes de enabledAt, usou recompensa não carimba, saldo e disponível, lista vazia = todos.

### Task 2: tabela + serviço + rotas
Model `AgendaLoyaltyRedemption` (id, companyId, phone, attendanceId unique, stampsUsed, createdAt). `loyalty.service.ts`: `getLoyaltySettings`, `saveLoyaltySettings` (enabledAt na primeira ativação), `getLoyaltyCardForPhone(companyId, phone)`. Rotas painel: GET/PUT `/agenda/loyalty/settings`, GET `/agenda/loyalty/card?phone=`. Rota pública: GET `/public/agenda/:companyId/loyalty/me` (sessão do cliente; `{ enabled:false }` se desligado).

### Task 3: fechamento do atendimento
`finishSchema.useLoyaltyReward`. Revalida dentro da transação (lock por telefone com `pg_advisory_xact_lock`), aplica desconto, grava `metadata.discount.type='loyalty'`, cria resgate na transação. Smoke: saldo 10/10 → usa, desconto = min(recompensa, base), resgate criado, saldo 0; sem saldo → 409; cupom bloqueado sem `allowCouponWithLoyalty`.

### Task 4: painel e site
Cupons: seção "Cartão fidelidade" (liga/desliga, carimbos, serviços que contam, recompensa, cupom junto). Atendimentos: ao fechar mostra "Cartão: X/N" e botão "Usar {serviço} grátis". Site: aba `fidelidade` com o cartão, "faltam X", selo e datas.
