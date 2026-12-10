# Studio Time

Agenda online para negócios de atendimento com hora marcada: **barbearias**, **studios/salões** e **clínicas e consultórios**. Tem site de agendamento para o cliente, painel de gestão, totem de autoatendimento e automações de WhatsApp para trazer o cliente de volta.

Um único produto atende os três perfis. Frontend, backend, schema Prisma e banco são próprios deste projeto.

## O que ele faz

**Para o cliente**
- Site público de agendamento, com conta do cliente (horários, histórico, remarcação e cancelamento)
- Cartão fidelidade virtual na conta do cliente
- Lista de espera: o cliente entra e recebe a vaga quando alguém desmarca
- Clube de assinatura com pagamento recorrente (Mercado Pago)
- Avaliação (NPS de 0 a 10) com redirecionamento para o Google quando a nota é alta
- Totem de autoatendimento (check-in, agendamento e avaliação)

**Para o dono**
- Agenda, atendimentos (abrir e fechar comanda com extras e produtos), clientes, profissionais e serviços
- Financeiro, comissões e estoque (com baixa automática por serviço)
- Cupons de desconto e cartão fidelidade, configuráveis no painel
- Relatórios e painel inicial com indicadores
- Perfis por segmento: nomenclatura, tema e conteúdo inicial mudam, a lógica é a mesma

**WhatsApp e retenção**
- **Fila de saída por barbearia**: cada barbearia tem a sua fila e envia em paralelo às demais. Esperas aleatórias entre mensagens, limite por hora e por dia, silêncio à noite para promoções e no máximo uma promoção por cliente por semana, para reduzir o risco de banimento
- **Descadastro**: o cliente que responde "parar" ou "sair" deixa de receber promoções
- **Retorno personalizado**: lembra o cliente de voltar com base no intervalo real entre as visitas dele (mediana das últimas visitas), ou em um prazo fixo
- **Vaga desmarcada**: oferece o horário para a lista de espera e, se ela estiver vazia, para clientes que estão "na época" de voltar
- **Dia fraco**: todo dia às 07:00 compara a ocupação dos próximos 7 dias com o histórico na mesma antecedência. Se o dia estiver bem abaixo do normal, sugere um desconto no painel. O dono aprova, o sistema cria um cupom válido só naquele dia e envia as mensagens
- **Cartão fidelidade**: um carimbo por atendimento fechado. Com o cartão cheio, o atendimento seguinte pode usar o serviço de recompensa. Configurável: quantos carimbos, quais serviços contam, qual é a recompensa e se o cupom vale junto
- Bot de agendamento por WhatsApp, caixa de entrada e aviso no painel quando a conexão cai

## Estrutura

```
Studio Time/
├── backend/         API Node/Express + Prisma + PostgreSQL
├── frontend/        SPA React + Vite + Tailwind (PWA): painel, site público e totem
├── design-system/   kit React tipado, tokens, assets e referências visuais offline
└── docs/superpowers/  especificações e planos de implementação
```

Stack: TypeScript, Node 20+, Express, Prisma 7, PostgreSQL, node-cron, Baileys (WhatsApp), React 18, Vite, Tailwind, Recharts, Vitest.

## Início rápido

Pré-requisitos: Node 20+ e PostgreSQL 14+.

```bash
# 1) Backend
cd backend
cp .env.example .env            # ajuste DATABASE_URL e JWT_SECRET
npm install
npm run db:deploy               # cria o schema em um banco novo e vazio
npm run db:seed                 # planos (+ SuperAdmin opcional)
npm run dev                     # http://localhost:5053

# 2) Frontend (outro terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173  (proxy /api -> :5053)
```

Abra `http://localhost:5173/criar-conta`, escolha o perfil e crie a conta.

> Use `npm run db:deploy` (migrate deploy), não `prisma migrate dev`: o schema tem índices de integridade escritos à mão que o `migrate dev` tentaria remover.

### Comandos úteis

| Onde | Comando | O que faz |
| --- | --- | --- |
| backend | `npm test` | testes (Vitest) |
| backend | `npm run typecheck` | checagem de tipos |
| backend | `npm run db:seed:demo` | dados de demonstração |
| frontend | `npm run build` | typecheck + build de produção |
| frontend | `npm run lint` | ESLint |
| frontend | `npm run ds:build` / `ds:check` | gera e confere o design system |

## Endereços do app

| Endereço | O que é |
| --- | --- |
| `/criar-conta`, `/login` | cadastro e entrada (o seletor de perfil fica no cadastro) |
| `/painel/*` | painel da empresa |
| `/agenda/:companyId` | site público de agendamento (aliases: `/agendar`, `/barber`, `/barbearia`, `/studio`) |
| `/agenda-review/:companyId/avaliar` | avaliação pública de atendimento |
| `/totem/:companyId/:totemSlug` | totem de autoatendimento |

## Perfis

O perfil é o campo `segment` da empresa (`barbearia`, `studio` ou `agenda`), escolhido no cadastro. O perfil muda a nomenclatura, o tema visual (`barber-theme`, `studio-theme`, `agenda-theme`), o conteúdo inicial do site e alguns recursos opcionais.

Os perfis ficam em [frontend/src/agenda/profile/profiles.ts](frontend/src/agenda/profile/profiles.ts). Para criar um novo, adicione uma entrada em `PROFILES` e o segmento em [backend/src/utils/segment.ts](backend/src/utils/segment.ts).

## WhatsApp

A conexão usa [Baileys](https://github.com/WhiskeySockets/Baileys), uma biblioteca **não oficial** do WhatsApp Web. Isso tem um risco real: o WhatsApp pode restringir números que enviam em volume ou de forma que pareça automática. Por isso todo envio passa pela fila de saída (`backend/src/modules/whatsapp-outbox`), que aplica espaçamento, limites, horário de silêncio e descadastro. Código novo que envia mensagem deve usar `enqueueWhatsAppMessage`, nunca enviar direto.

As tarefas agendadas (lembretes, fila, lista de espera, dia fraco) rodam no `node-cron` dentro do processo do backend. Em produção com vários processos, mantenha-as em uma única instância.

Para investigar quedas de conexão: `node backend/scripts/whatsapp-disconnect-report.mjs <logs>`. Para o levantamento de falhas do bot: `npx tsx scripts/whatsapp-bot-survey.ts` (dentro de `backend/`).

## Documentação

- [backend/README.md](backend/README.md): API, banco, variáveis, integrações e scripts
- [frontend/README.md](frontend/README.md): app web, perfis, totem e build
- [docs/superpowers/specs](docs/superpowers/specs): desenho das funcionalidades de WhatsApp, retenção, fidelidade e dia fraco
- [docs/superpowers/plans](docs/superpowers/plans): planos de implementação
- [docs/superpowers/2026-12-05-relatorio-final.md](docs/superpowers/2026-12-05-relatorio-final.md): decisões tomadas e pendências dessa etapa
- [RELATORIO_EXTRACAO.md](RELATORIO_EXTRACAO.md): origem do projeto, comparação funcional e testes

## Design system

O kit visual vive em `design-system/` e é uma dependência local do frontend (`"@studiotime/design-system": "file:../design-system"`). Mantenha `frontend/` e `design-system/` como diretórios irmãos. Em `frontend/`, rode `npm ci`, `npm run ds:build`, `npm run ds:check`, `npm run lint` e `npm run build`. Não importe o reset global do kit na SPA.

- [Referências visuais offline](design-system/reference/index.html): nove HTMLs que abrem direto no navegador
- [Relatório de migração](design-system/RELATORIO_MIGRACAO.md) e [relatório da adoção visual](design-system/RELATORIO_ADOCAO_VISUAL.md)
