# Studio Time: Relatório de extração

Origem: `S:\projetos` (branch `main`, árvore de trabalho em 2026-10-31). O sistema original **não foi alterado**.
Mesma abordagem do DRFinance e do DRObras: cópia independente, sem laços com o original nem com os demais projetos.

O Studio Time reúne três painéis do original, que eram módulos separados com muito código duplicado:
`painel/agenda` (base técnica), `painel/studio` e `painel/barber`. Eles viraram um único produto com **perfis**
(`agenda`, `studio`, `barbearia`).

## 1. Estrutura criada

```
S:\DR\Studio Time
├── backend/
│   ├── prisma/schema.prisma (53 modelos) + 2 migrations (init + integridade)
│   ├── scripts/ seed.ts, set-global-config.ts
│   └── src/ config, database, infra, middlewares, routes, services, utils
│       modules: auth, company-info, company-users, company-settings, devices, totems, totem-pages,
│                totem-presence, public-totem-auth, public-agenda, public-media, payments,
│                mercadopago-accounts, avaliacao-marketing, whatsapp e 19 módulos agenda-*
└── frontend/
    └── src/ agenda (painel + perfis), pages (login, cadastro, site público, avaliações),
             totem (autoatendimento), config, services, utils, components, contexts, pwa
```

Cada lado tem `package.json`, `.env.example`, `.gitignore` e `README.md`. Nenhum repositório Git foi inicializado.

## 2. Funcionalidades migradas

- Painel: dashboard, agenda, serviços, profissionais (horários, folgas, comissão e salário), clientes, atendimento,
  conversas (inbox de WhatsApp), totens (lista, criação, personalização, tela ociosa), marketing e campanhas,
  WhatsApp (conexão, modos, templates, bot), site de agendamento configurável, clube de assinatura, estoque,
  financeiro, comissões, pagamentos (Mercado Pago), relatórios, cupons, pesquisas, usuários, plano e configurações.
- Site público de agendamento (`/agenda/:companyId`), com lista de espera, remarcação e pagamento de sinal.
- Páginas públicas de avaliação interna e de avaliação no Google.
- Totem de autoatendimento: vínculo do dispositivo, tela ociosa, check-in, agendamento e avaliação, com cache offline.
- Cadastro público com escolha de perfil, planos e período de teste.
- Perfis: nomenclatura, tema visual, conteúdo padrão do site e flags por perfil.

### Comparação funcional entre os três painéis

O critério foi: nenhuma função de nenhum dos três painéis pode sumir. A comparação usou os três painéis e
os arquivos de serviço/API de cada um.

| Item | Situação |
| --- | --- |
| Núcleo (agenda, serviços, profissionais, clientes, atendimento, financeiro, comissões, relatórios, cupons, pesquisas, usuários) | Idêntico nos três. Uma só implementação, usando `painel/agenda` como base |
| Clube de assinatura | Só existia em `agenda`. Disponível para os três perfis |
| Conversas / inbox de WhatsApp | Só existia em `agenda`. Disponível para os três perfis |
| Comissão do profissional na venda de produtos (cadastro do produto) | Só existia em `barber`. Mantida e ligada por flag (`stockProductCommission`), ativa só no perfil Barbearia, como no original. O backend já aceitava o dado para os três perfis |
| Follow-up do bot de WhatsApp 15 min sem agendamento | Só em `studio` e `barber`. Mantido no template; ligado nesses perfis (`botFollowUp15m`) |
| Nomenclatura e ícones (barbeiro, estúdio, empresa) | Vêm do perfil |
| Tema visual | Uma classe CSS de escopo por perfil, em `agenda/profile/theme.css` |
| Conteúdo padrão do site público e do site configurável | Vem do perfil (`site` e `publicPage`) |
| Layout do painel do Barbearia | **Aproximação.** O layout próprio do Barbearia foi substituído pelo layout comum com o tema e os ícones do perfil. A estrutura de telas e as funções são as mesmas, mas o desenho não é pixel a pixel igual |
| Sugestões de funcionalidades (`agenda` e `barber`) | **Não migrada.** É um quadro de sugestões enviado ao dono da plataforma, com módulo próprio no backend (`feature-suggestions`) e gestão no console de SuperAdmin, que não foi extraído. Decisão sua: ver pendência 3 |

## 3. Dependências identificadas e resolvidas

- **Serviços e profissionais:** os painéis `studio` e `agenda` gravavam serviços, profissionais e estoque em chaves
  antigas de `company_settings`, que o backend do original bloqueia com 409 ("agora é relacional"). Só o `barber`
  usava os endpoints relacionais. No Studio Time todos os perfis usam os endpoints relacionais (`/api/agenda/services`,
  `/professionals`, `/stock/*`). O bloqueio 409 foi mantido para as chaves antigas.
- **Segmento:** o backend do original já separava segmentos. No Studio Time `Company.segment` ∈ `agenda`, `barbearia`,
  `studio` e os planos são compartilhados (`PLAN_SEGMENT = 'agenda'`).
- **Totem:** o router único do original (que escolhe a experiência por segmento, com igreja, clínica, varejo, cantina)
  foi reduzido a uma só experiência. Gate de vínculo, tela ociosa, teclado virtual e runtime foram copiados com os
  imports remapeados. Removido o provider de carrinho do varejo.
- **Páginas padrão do totem:** o original cria páginas de igreja (Dízimo, Oferta, Doação) em todo totem novo. O totem
  de agenda usa módulos do `TotemConfig`, não páginas. A criação das páginas padrão foi removida do backend.
- **Fila de senhas:** as tabelas do `UniversalQueue` ficaram no schema porque o fluxo de check-in do totem as referencia.
  Não há tela nem rota de fila.
- **Integrações:** WhatsApp (Baileys), Mercado Pago e R2 foram copiados de forma independente e ficam desativados
  enquanto as variáveis estiverem vazias. Nenhuma sessão de WhatsApp, `.env` ou credencial do original foi copiada.
- **Cobrança da plataforma:** assinatura, cupom e renovação foram mantidos (módulos `payments` e `saas-billing`).
- **Identificadores internos herdados:** `totem_lifecycle_events.company_id` é texto no schema, como no original.
  As chaves de localStorage do totem usam o prefixo `viau:totem`, herdado do original.

## 4. Testes realmente executados

Ambiente: PostgreSQL 16 descartável (porta 54329), backend em `:5053`, Vite em `:5173`, navegador automatizado.

Banco e backend
- `prisma migrate deploy` em banco vazio: as duas migrations aplicam sem erro (54 tabelas).
- `prisma migrate diff` do banco migrado contra o schema: a única diferença são os 4 índices únicos parciais
  escritos à mão na migration de integridade (esperado, o Prisma não os modela).
- `npm run db:seed` em banco vazio: cria os planos "Teste grátis" e "Plano mensal".
- `tsc --noEmit` do backend e do frontend: sem erros. `vite build` do frontend: conclui e gera o PWA.
- Cadastro via API com `product=barber`: grava `segment = 'barbearia'`.
- `PUT/GET /api/agenda/professionals` e `/services`: gravam e leem de forma relacional.
- `PUT/GET /api/agenda/stock/products`: persiste a comissão do produto (modo, percentual, valor fixo).
- `GET /api/public/agenda/:id/ui`: devolve o perfil da empresa (um erro encontrado e corrigido: o `select` não pedia o segmento).

Navegador (perfil Barbearia)
- Cadastro pela UI com o seletor de perfil, login e navegação até o painel.
- Painel com tema `barber-theme`, menu e termos do perfil ("Painel da Barbearia", "Barbeiros", "Serviços da Barbearia").
- Lista de serviços carrega o serviço gravado pela API.
- Site público `/agenda/:companyId` com textos, destaques, galeria e termos do perfil Barbearia.
- Estoque: cadastro de produto com comissão pela UI, gravado e relido pela API.
- Totem: criação pela UI; vínculo automático; tela inicial (Check-in, Agendar, Avaliar); telas de agendamento, check-in,
  avaliação e ociosa renderizam com os termos do perfil.

## 5. Não testado / limitações

- Perfis **Studio** e **Agenda** na UI: só foram testados pela comparação de código e pelo typecheck. O fluxo completo
  no navegador foi feito no perfil Barbearia.
- Fluxos completos do site público (escolher serviço, profissional e horário, confirmar, remarcar, lista de espera) e do
  totem (concluir check-in, agendamento e avaliação): as telas abrem, mas a reserva ponta a ponta não foi executada.
- Pagamento de sinal e assinatura (Mercado Pago), envio real de WhatsApp (Baileys) e e-mail: não testados
  (sem credenciais, por regra do projeto).
- Upload de imagens: depende de R2 e não foi testado. Ver pendência 1.
- Instalação do totem como PWA em aparelho real e o app Android: não testados. No teste, o modo standalone
  foi simulado no navegador.
- Os cron jobs (lembretes e cobranças) rodaram desligados (`DISABLE_SCHEDULERS=true`).
- Não há testes automatizados no projeto (o script `npm test` existe, mas não há arquivos de teste).

## 6. Pendências e achados

1. **Upload exige R2.** Sem Cloudflare R2 as rotas de upload falham e o formulário de serviço não conclui, porque a
   imagem do serviço é obrigatória. Isso é igual ao original. Decisão sua: manter assim, ou criar um modo de disco local
   para desenvolvimento.
2. **Totem novo nasce offline.** Comportamento do original: o administrador precisa colocá-lo online na lista de totens
   antes de vincular o aparelho. A tela de criação diz "Salvar e Ativar", o que sugere o contrário.
3. **Console de SuperAdmin.** O original tem um painel de SuperAdmin amplo. No Studio Time ficou só o seed do SuperAdmin e
   o script `config:set`. Decisão sua: criar um mini-admin ou manter por linha de comando.
4. **Lembretes de WhatsApp.** Com mais de uma empresa ativa é preciso definir `WHATSAPP_AGENDA_COMPANY_ID` para
   o bot responder; os lembretes automáticos seguem o comportamento do original.
5. **Bug herdado do original:** os painéis `studio` e `agenda` gravavam serviços e profissionais em chaves bloqueadas
   pelo backend (409). Corrigido no Studio Time ao usar só os endpoints relacionais. Não foi corrigido no original.
6. **Resíduos inertes de outros produtos:**
   - `whatsapp.manager.ts` mantém um atalho de envio automático de relatório que só atua em links com `/dr-obras/`;
     nunca dispara no Studio Time.
   - `totem/offline/segmentPrefetch.ts` mantém ramos de pré-carga de outros segmentos (varejo, igreja); nunca são
     acionados porque a sessão do totem é sempre de agenda.
   - `PublicBookingPage` e `AgendaSitePage` ainda têm alguns textos fixos herdados do Studio sem passar pelo perfil
     (por exemplo o exemplo "Escova + Hidratação" em Serviços). Sem efeito funcional.
7. **Ícones do PWA:** os ícones `studiotime-192.png` e `studiotime-512.png` são cópias do favicon provisório. Trocar pela
   arte final antes de publicar.
8. **Peso do bundle:** `PublicBookingPage` e o painel geram chunks grandes (vite avisa acima de 700 kB).

## 7. Sistema original

Verificado ao final: `git status` do repositório original mostra apenas as alterações que já existiam antes
(`backend/src/server.ts`, arquivos do `via-tv-android` e do cache de TTS, mais arquivos não rastreados antigos).
Nenhum arquivo foi criado, alterado ou removido por esta extração. Nenhum banco de produção foi acessado: os testes
rodaram em PostgreSQL local descartável.

## Atualização posterior — 05/11/2026

O relatório acima registra a extração original. Posteriormente, o kit Claude Design foi triado e incorporado em `design-system/` como dependência local optativa do frontend, com CSS de escopo, lint integrado, verificações automatizadas e referências HTML offline. Veja o [relatório de migração](design-system/RELATORIO_MIGRACAO.md) e o [guia de uso](design-system/README.md). A afirmação histórica de ausência de testes não inclui os novos checks de integração do kit.
