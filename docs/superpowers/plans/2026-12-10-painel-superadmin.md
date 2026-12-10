# Painel de super admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Super admin entra em `/admin` e gerencia planos (por tipo de negócio), cupons e empresas; cadastro e cobrança passam a respeitar o tipo do plano.

**Architecture:** Auth admin própria (JWT com segredo separado) → rotas `/api/admin/*` → telas `/admin/*` no front atual. `PLAN_SEGMENT` fixo é trocado por `planSegmentsFor(segment)` em todas as rotas de cobrança.

**Tech Stack:** Express, Prisma 7 (migração SQL), jsonwebtoken, bcrypt, zod, vitest; React + design system atual.

**Spec:** `docs/superpowers/specs/2026-12-10-painel-superadmin-design.md`

## Global Constraints
- Tipos: `barbearia | studio | tatuagem | agenda | todos` (`agenda` = "Outro serviço"; `todos` = vale para qualquer tipo).
- Token admin: segredo `ADMIN_JWT_SECRET` ou `JWT_SECRET + ':admin'`; claim `kind: 'superadmin'`; `expiresIn: '8h'`; só header `Authorization: Bearer`.
- Migrações com `npx prisma migrate deploy` (nunca `migrate dev`); nome `20261210120000_plan_segments_admin`.
- Nada de apagar plano.
- Textos de UI em português; design system existente.

## Review Focus
- Token de empresa (mesmo com `role: 'superadmin'`) chamando `/api/admin/*` → 401.
- Token admin chamando rota de empresa → 403 (assinatura inválida).
- Empresa de tatuagem chamando checkout com `planId` de plano `barbearia` → recusado.
- Planos antigos (`agenda`) continuam aparecendo no cadastro de todos os tipos depois da migração.
- Empresa bloqueada com sessão aberta → próxima chamada 403.

---

### Task 1: Planos e cupons por tipo

**Files:**
- Create: `backend/prisma/migrations/20261210120000_plan_segments_admin/migration.sql`
- Modify: `backend/prisma/schema.prisma` (`SaasCoupon.segment String?`), `backend/src/utils/segment.ts`, `backend/src/routes/public.routes.ts`, `backend/src/routes/billing.routes.routes.{applycoupon,checkout,checkoutcard,mp,subscribecard}.ts`, `backend/src/services/saas-billing-renewal.service.ts`, `backend/scripts/seed.ts` (`SEGMENT = 'todos'`)
- Test: `backend/src/utils/segment.test.ts`

**Interfaces:**
- Produces: `PLAN_SEGMENTS = ['barbearia','studio','tatuagem','agenda','todos'] as const`; `planSegmentsFor(companySegment: string): string[]` → `[normalizado, 'todos']` (segmento inválido → `['todos']`); `couponAppliesToSegment(couponSegment: string | null, companySegment: string): boolean`.
- Remove: `PLAN_SEGMENT`.

- [ ] Test: `planSegmentsFor('tatuagem')` → `['tatuagem','todos']`; `planSegmentsFor('xyz')` → `['todos']`; `couponAppliesToSegment(null,'studio')` → true; `couponAppliesToSegment('barbearia','studio')` → false.
- [ ] Run `npx vitest run src/utils/segment` → FAIL.
- [ ] Implement; migração SQL: `UPDATE "Plan" SET segment='todos' WHERE segment='agenda';` + `ALTER TABLE saas_coupons ADD COLUMN segment TEXT;` (conferir nome real da tabela Plan no schema).
- [ ] Trocar cada `segment: PLAN_SEGMENT` por `segment: { in: planSegmentsFor(company.segment) }` (buscar a empresa onde a rota ainda não busca). Cadastro público: `GET /public/plans?product=` usa o segmento do produto. Cupom: recusar com 400 "Cupom não vale para este tipo de negócio." quando `couponAppliesToSegment` for falso.
- [ ] `npx prisma migrate deploy` no banco local; `npx prisma generate`; `npx tsc --noEmit -p .`; suíte verde. Commit.

### Task 2: Login e middleware do super admin

**Files:**
- Create: `backend/src/modules/superadmin/adminAuth.ts`, `backend/src/modules/superadmin/adminAuth.routes.ts`
- Modify: `backend/src/routes/index.ts` (montar `/admin`), `backend/src/middlewares/auth.ts` (empresa bloqueada → 403)
- Test: `backend/src/modules/superadmin/adminAuth.test.ts`

**Interfaces:**
- `signAdminToken(admin: { id: string; email: string }): string`
- `requireSuperAdmin(req, res, next)` — valida header com segredo admin e `kind === 'superadmin'`, confere `SuperAdmin.active`; põe `req.admin = { id, email }`.
- `POST /api/admin/login` `{ email, password }` → `{ token, admin: { email } }`; credencial errada → 401 genérico "E-mail ou senha inválidos."; `loginLimiter`-equivalente.
- `GET /api/admin/me` → `{ email }`.
- Middleware de empresa: se `company.active === false` → 403 `{ code: 'COMPANY_BLOCKED' }` (no mesmo `findUnique`, selecionando `active`).

- [ ] Tests: token admin válido passa; token assinado com `JWT_SECRET` e `role: 'superadmin'` → 401; token sem `kind` → 401; admin inativo → 401; login com senha errada → 401 sem dizer qual campo; empresa `active: false` → 403 no `authenticateToken`.
- [ ] RED → implement → GREEN. Commit.

### Task 3: Rotas de planos, cupons e empresas

**Files:**
- Create: `backend/src/modules/superadmin/admin.routes.ts`, `backend/src/modules/superadmin/admin.service.ts`
- Test: `backend/src/modules/superadmin/admin.service.test.ts`

**Interfaces (todas atrás de `requireSuperAdmin`, prefixo `/api/admin`):**
- `GET /plans?segment=` · `POST /plans` · `PUT /plans/:id` — campos: `name, segment, validity, monthlyPrice, annualPrice?, validityPrice?, userLimit?, branchLimit?, modules?, visible, active`. zod: preço ≥ 0, `segment ∈ PLAN_SEGMENTS`.
- `GET /coupons` (com `_count.redemptions` consumidas) · `POST /coupons` · `PUT /coupons/:id` — `code` (maiúsculo, único), `percent 1..100`, `appliesTo?`, `segment?`, `maxRedemptions?`, `startsAt?`, `endsAt?`, `active`.
- `GET /companies?q=&segment=&page=` (50 por página) → `{ id, name, segment, active, plan: { id, name } | null, billing: resolveBillingSnapshot(...) , situacao: 'teste'|'ativa'|'vencida'|'bloqueada' }`.
- `POST /companies/:id/block` `{ active: boolean }` · `POST /companies/:id/plan` `{ planId }` (recusa plano de outro tipo) · `POST /companies/:id/extend` `{ days: 1..365 }` → `activeUntil = max(agora, activeUntil) + days`, `status: 'active'`.
- Produces: `computeSituacao(company, now): Situacao` (puro, testado).

- [ ] Tests (prisma mockado): `computeSituacao` para teste vigente / ativa / vencida há 4 dias / bloqueada; `extend` soma a partir de `activeUntil` futuro e de agora quando vencido; trocar para plano de outro tipo → erro; cupom com código duplicado → 409; percent 0 → 400.
- [ ] RED → implement → GREEN; `tsc` limpo. Commit.

### Task 4: Telas do admin

**Files:**
- Create: `frontend/src/admin/` (`adminApi.ts`, `AdminLoginPage.tsx`, `AdminLayout.tsx`, `AdminPlansPage.tsx`, `AdminCouponsPage.tsx`, `AdminCompaniesPage.tsx`)
- Modify: `frontend/src/router.tsx` (rotas `/admin/*`)

- [ ] `adminApi`: axios próprio (sem cookies, `withCredentials: false`), token de `localStorage['dragenda:admin']`; 401 → limpa e vai para `/admin/login`.
- [ ] Planos: abas Todos/Barbearia/Beleza/Tatuagem/Outro; tabela (nome, tipo, preço, validade, visível, ativo); formulário criar/editar.
- [ ] Cupons: tabela (código, %, tipo, usos/limite, período, ativo); formulário.
- [ ] Empresas: busca + filtro por tipo; tabela (nome, tipo, plano, situação, vencimento); ações bloquear/desbloquear (com confirmação), trocar plano (só planos do tipo + todos), dar dias.
- [ ] `npx tsc --noEmit` e build do front limpos. Verificar no navegador (5174): login admin do seed, criar plano "Tatuagem Pro" tipo tatuagem; `/criar-conta?perfil=tatuagem` mostra o plano e `?perfil=barber` não; bloquear a demo-barber e ver o painel dela recusar. Commit.

### Task 5: Fechamento
- [ ] `.env.example`: `ADMIN_JWT_SECRET=` com comentário.
- [ ] Suíte backend verde; revisão final independente; commit.
