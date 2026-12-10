# Painel de super admin (planos por tipo, cupons, empresas) — design

**Data:** 2026-12-10 · **Status:** aprovado na conversa

## Por quê
Para cobrar das empresas é preciso criar/ajustar planos e cupons e acompanhar quem pagou. Hoje planos só nascem pelo `scripts/seed.ts` e a tabela `SuperAdmin` não tem login nem uso. Os tipos de negócio (barbearia, beleza, tatuagem, outro) precisam de preços próprios.

## Objetivos
- Login separado em `/admin` com a tabela `SuperAdmin` (conta criada pelo seed).
- **Planos:** listar (filtro por tipo), criar, editar, ocultar/desativar. Sem apagar (há empresas ligadas).
- **Planos por tipo:** `Plan.segment` ∈ `barbearia | studio | tatuagem | agenda | todos`. Cadastro e cobrança mostram/aceitam só planos do tipo da empresa + `todos`.
- **Cupons:** listar com nº de usos, criar, editar, desativar; cupom pode valer para um tipo ou todos.
- **Empresas:** lista com tipo, plano, situação (teste, ativa, vencida, bloqueada) e vencimento; ações: bloquear/desbloquear, trocar plano, dar dias grátis.

## Não-objetivos
- Painel/rotas separados por tipo (descartado: mesmo código 4×).
- Apagar plano, relatórios financeiros, gestão de vários super admins pela tela (seed continua criando).
- Reembolso/estorno pelo painel.

## Anti-objetivos
- Token do admin valer no painel das empresas, ou o contrário.
- Empresa comprar plano de outro tipo (mais barato) chamando a API direto.
- Planos existentes sumirem do cadastro após a mudança.

## Abordagens
1. **Um painel, planos com campo Tipo** — *escolhida*: o banco já tem `Plan.segment`; muda só dado e filtro.
2. Painel e rotas por tipo — 4× código, toda correção em 4 lugares.

## Decisões
- **Token do admin:** JWT assinado com segredo próprio (`ADMIN_JWT_SECRET`, ou derivado de `JWT_SECRET` + `:admin`), claim `kind: 'superadmin'`, validade 8 h, só via header `Authorization`. Assinatura diferente ⇒ token de empresa não passa no admin e vice-versa.
- Login admin com o mesmo rate limit do login normal; atualiza `SuperAdmin.lastLogin`.
- Migração: planos com `segment = 'agenda'` (hoje = "todos") viram `todos`; `SaasCoupon` ganha `segment String?` (null = todos). Seed passa a criar planos `todos`.
- `PLAN_SEGMENT` sai; no lugar, `planSegmentsFor(companySegment) = [companySegment, 'todos']` usado no cadastro público e em todas as rotas de cobrança (checkout, cartão, assinatura, cupom, renovação, lista de planos).
- Bloquear = `Company.active = false`. O login já recusa; o middleware de auth passa a recusar também sessões abertas (403 `COMPANY_BLOCKED`).
- Dar N dias grátis = `metadata.billing.activeUntil = max(agora, activeUntil) + N dias` (o middleware de cobrança já respeita).
- Trocar plano = `Company.saasPlanId`, validando tipo do plano.
- Front: rotas `/admin/login`, `/admin/planos`, `/admin/cupons`, `/admin/empresas` dentro do app atual, token em `localStorage['dragenda:admin']`, design system existente.

## Fica para o construtor
Layout das telas, textos de erro, paginação simples (50 por página) na lista de empresas.
