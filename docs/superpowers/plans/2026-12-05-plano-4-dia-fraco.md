# Plano 4 — Dia fraco

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** detectar dias com agenda fraca (D+1 a D+7), sugerir desconto no painel; o dono aprova e o sistema cria o cupom do dia e manda mensagens pela fila (prioridade 2).

**Architecture:** módulo `backend/src/modules/agenda-weak-day/`: regra pura (`weakDay.ts`, testada), serviço (ocupação, base, público, aprovar/dispensar), rotina diária 07:00, rotas do painel. Cupom com `metadata.validDate` checado em todo lugar que valida cupom. Cartão no Início do painel.

**Spec:** docs/superpowers/specs/2026-12-04-whatsapp-retencao-fidelidade-design.md (5.5)

## Global Constraints
- Rotina 07:00 no fuso do app (`APP_TIMEZONE`), dias D+1..D+7.
- Capacidade = minutos de trabalho de cada profissional (interseção com horário da empresa, como `getAvailableSlots`) menos bloqueios.
- Ocupação = minutos agendados (não cancelados; duração do serviço, padrão 30) / capacidade.
- Base: mesmo dia da semana nas últimas 8 semanas, contando só agendamentos com `createdAt` ≤ agora − 7k dias (mesma antecedência). Fraco se ocupação atual ≤ 70% da base e ≥ 4 semanas com dados.
- `AgendaWeakDaySuggestion`: companyId, day (AAAA-MM-DD), occupancyNow, occupancyBaseline, suggestedPercent (15), audienceSize, status SUGGESTED|APPROVED|DISMISSED|EXPIRED, couponId, createdAt. Única por (companyId, day). Expira quando o dia passa.
- Público: visita nos últimos 90 dias, sem agendamento futuro, não descadastrado, mais "na época" primeiro, máximo 40.
- Aprovar: cupom PERCENT, código legível (`TERCA15`), `metadata = { validDate, source: 'weak_day', suggestionId }`; mensagens prioridade 2.
- Cupom com `validDate` só vale naquela data (fechamento do atendimento e rota de validação).

## Review Focus
1. Aprovar duas vezes (duplo clique) — um cupom e um lote de mensagens só.
2. Dia sem horário de trabalho (fechado) — capacidade 0 não pode virar "fraco".
3. Empresa nova com menos de 4 semanas de histórico — nada sugerido.
4. Cupom do dia usado em outra data — recusado no fechamento e na validação.
5. Rotina rodando duas vezes no mesmo dia — não duplica sugestão.

### Task 1: regra pura + testes
`weakDay.ts`: `dayCapacityMinutes`, `bookedMinutes`, `evaluateWeakDay({ occupancyNow, samples }) → { weak, baseline }`, `isCouponValidOn(metadata, dayKey)`, `weakDayCouponCode(dayKey, percent)`.

### Task 2: tabela + serviço + rotina
Model + migração à mão. `weakDay.service.ts`: `computeOccupancy(companyId, dayKey, createdBefore?)`, `detectWeakDays(companyId, now)`, `loadWeakDayAudience(companyId, dayKey, max)`, `expirePastSuggestions`. Cron `0 7 * * *` com timezone do app. Smoke com histórico sintético.

### Task 3: aprovar/dispensar + cupom do dia
Rotas GET/POST approve/dismiss. Aprovação com `updateMany where status=SUGGESTED` (só um aprova). `isCouponValidOn` no fechamento e no `/coupons/validate`. Smoke.

### Task 4: cartão no Início do painel
`WeakDaySuggestionsCard` no Dashboard: dia, ocupação vs normal, desconto, público (tamanho), texto com prévia, "Aprovar e enviar" / "Dispensar".
