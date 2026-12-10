# Studio Time: backend

API Node/Express (TypeScript) com Prisma 7 sobre PostgreSQL. Atende o painel, o site público de agendamento,
o totem e o assistente de WhatsApp.

## Requisitos

- Node 20+
- PostgreSQL 14+ (banco próprio, vazio)

## Instalação

```bash
cp .env.example .env     # defina DATABASE_URL e JWT_SECRET (obrigatórios)
npm install
npm run db:deploy        # aplica as migrations em um banco vazio
npm run db:seed          # cria os planos; SuperAdmin só se SEED_SUPERADMIN_* estiverem preenchidos
npm run dev              # http://localhost:5053
```

## Scripts

| Script | Função |
| --- | --- |
| `npm run dev` | gera o Prisma Client e sobe a API com recarga automática |
| `npm run build` / `npm start` | compila para `dist/` e executa |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:deploy` | `prisma migrate deploy` (único comando usado para criar/atualizar o banco) |
| `npm run db:migrate:dev` | cria nova migration durante o desenvolvimento |
| `npm run db:seed` | planos de assinatura e SuperAdmin opcional |
| `npm run config:set` | grava configuração global (chaves da plataforma) |

## Banco de dados

- `prisma/schema.prisma`: 53 modelos.
- `20260101000000_init`: schema completo, gerado do schema Prisma.
- `20260101000100_agenda_integrity`: CHECKs e índices únicos parciais que o Prisma não modela
  (uma reserva só pode ter um atendimento aberto; idempotência de movimentos, ajustes e reservas de estoque).
  Por isso `prisma migrate diff` contra o schema mostra exatamente esses quatro índices. É esperado.
- Use sempre `migrate deploy`. Não use `db push`, que apagaria esses índices.

## Perfis e planos

`Company.segment` guarda o perfil (`agenda`, `barbearia`, `studio`). Os planos de assinatura são compartilhados
pelos três perfis (`Plan.segment = 'agenda'`). O cadastro público (`POST /api/public/signup`) recebe
`product` (`agenda`, `barber`, `studio`) e grava o segmento correspondente.

## Módulos

`auth`, `company-info`, `company-users`, `company-settings`, `devices` e `totems` (cadastro e ativação de totens),
`totem-pages`, `totem-presence`, `public-totem-auth` (sessão, check-in, reserva e avaliação do totem),
`public-agenda` (site público), `public-media`, `payments`, `mercadopago-accounts`,
`avaliacao-marketing` (campanhas de avaliação) e os módulos `agenda-*`:
bookings, attendance, config (serviços, profissionais, horários), finance (financeiro, comissões, agentes IA),
stock, coupons, club (assinatura), crm, reviews, waitlist, site, notifications e WhatsApp
(templates, modo, inbox, bot, agente, automação).

Serviços, profissionais e estoque são relacionais (`/api/agenda/services`, `/professionals`, `/stock/*`).
As chaves antigas de `company_settings` para esses dados são bloqueadas pela API (409).

## Integrações

Todas opcionais. Ficam desativadas enquanto as variáveis estiverem vazias.

- **WhatsApp (Baileys):** cada empresa pareia o próprio número em *WhatsApp* no painel. A sessão fica em
  `WHATSAPP_AUTH_PATH` (não versionar). Envio automático de lembretes depende de `DISABLE_SCHEDULERS=false`.
- **Mercado Pago:** conta de cada empresa em *Pagamentos*. Em produção defina `MP_WEBHOOK_SIGNATURE_SECRET`.
- **Cloudflare R2:** necessário para qualquer upload (imagem de serviço, foto de profissional, logo, galeria).
  Sem R2 as rotas de upload falham e o cadastro de serviço pelo painel não conclui, porque a imagem é obrigatória.
- **OpenAI:** só para os agentes financeiros.

## Observações operacionais

- Um totem novo nasce com status `offline`. O administrador precisa colocá-lo `online` na lista de totens;
  enquanto estiver offline, o vínculo e as telas respondem 403.
- O totem só roda como PWA instalado ou no app Android; no navegador comum mostra a tela de vínculo.
- Limite de login: 10 tentativas por 15 minutos por origem. Reiniciar a API zera o contador em desenvolvimento.
- `/health` responde sem autenticação; `/metrics` exige `METRICS_TOKEN` em produção.
