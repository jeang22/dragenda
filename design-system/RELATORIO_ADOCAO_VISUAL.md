# Adoção visual do design system

Data: 05/11/2026. Correção posterior à triagem inicial.

A primeira integração disponibilizou o kit como dependência, mas a aplicação continuava com a interface anterior. Nesta etapa, o kit passou a ser consumido pelas telas reais.

## O que mudou

- Login: formulário com `Input`, `Button` e `Icon` do kit, superfícies no canvas cinza, ação primária com ícone circular e painel institucional. Branding e autenticação existentes foram preservados.
- Layout compartilhado do painel: sidebar branca flutuante com navegação ativa escura, `Topbar` canônica, raios e espaçamentos do kit. Desktop com sidebar de 272px, tablet com barra de ícones de 76px, celular com menu completo e atalhos inferiores. Os links continuam sendo links do roteador, com os mesmos destinos.
- Dashboard: `PageHeader`, `Card`, `KpiCard` e `IconButton` canônicos. Os indicadores usam as coleções e os cálculos já existentes; não foram inseridos números fictícios.
- Tipografia: Geist e Geist Mono locais. As classes Tailwind e os controles compartilhados usam a nova tipografia e a linguagem de superfícies, campos e ações.
- Paleta: `palette.generated.css` deriva canais RGB dos tokens canônicos para compatibilidade com as classes existentes. Não há uma segunda paleta editável independente.
- Modo escuro: adaptação semântica do kit, links com contraste adequado e cores derivadas dos mesmos tokens.
- Acessibilidade: nomes dos links preservados na barra compacta, região do calendário alcançável por teclado, hierarquia de títulos do dashboard corrigida e contraste do aviso de assinatura melhorado.

Os estilos compartilhados alcançam as demais telas do painel, sem reescrever os formulários, tabelas, endpoints ou regras de negócio de cada módulo. Nomenclatura por perfil, marca da empresa e cores personalizadas salvas foram mantidas. Sites públicos com branding configurável não receberam uma troca geral de layout. Os logos DrObras continuam como referência de origem, sem substituir a identidade do produto.

## Arquivos de integração

| Arquivo | Função |
| --- | --- |
| `frontend/src/main.tsx` | Carrega o CSS com escopo e a adaptação do produto |
| `frontend/src/design-system/adoption.css` | Adapta temas, superfícies, layout responsivo e modo escuro |
| `frontend/src/design-system/palette.generated.css` | Canais RGB gerados dos tokens canônicos |
| `frontend/scripts/build-design-system.mjs` | Regenera a paleta, além dos artefatos já existentes |
| `frontend/src/shared/uiMode.ts` | Aplica o escopo do kit nas telas de acesso |
| `frontend/src/pages/LoginPage.tsx` | Login consumindo os componentes reais |
| `frontend/src/agenda/layouts/AgendaLayout.tsx` | Shell responsivo e cores personalizadas |
| `frontend/src/agenda/pages/DashboardPage.tsx` | Dashboard consumindo os componentes reais |
| `frontend/vite.config.ts` | Permite servir os assets do pacote irmão no desenvolvimento |

## Correção no servidor local

O navegador declarava `font-family: Geist`, mas o Vite respondia **403** aos WOFF2 da pasta irmã. A declaração CSS sozinha mascarava o uso de fallback. A causa foi reproduzida em um teste que falhou com `403 !== 200` antes da correção.

Foi acrescentado `server.fs.allow` apenas para `frontend/` e `design-system/`, conforme a [documentação do Vite 5.4.21](https://github.com/vitejs/vite/blob/v5.4.21/docs/config/server-options.md#serverfsallow). O modo estrito permanece ativo. O teste agora confere status 200, MIME `font/woff2`, igualdade dos bytes e a recusa de um arquivo do backend com 403. No navegador, a checagem também confirma uma face Geist efetivamente carregada.

## Verificações

- `npm run build`: typecheck da aplicação e do contrato do kit, build de produção e PWA. Mantidos os avisos conhecidos de chunk grande e import estático/dinâmico de `offlineLog.ts`.
- `npm run ds:check`: seis testes de integração, incluindo o servidor local e as fontes reais.
- `npm run lint`: configuração de aderência aplicada também aos novos consumidores.
- Perfis Barbearia, Studio e Agenda: conferidos com fixtures locais existentes, incluindo fonte carregada, canvas, sidebar, indicadores e ausência de overflow horizontal.
- Painel: conferido em 375, 768 e 1440px. Agenda, serviços, clientes e configurações: abertura e recursos de rede conferidos em desktop. [Evidência estruturada](audit/adoption/checks.json).
- Login: conferido nas mesmas três larguras, com fonte carregada e sem falhas de rede. Navegação por Tab entre e-mail, recuperação e senha; envio vazio mantido na validação nativa. Logout da sessão de QA volta ao login.
- Menu móvel: abertura e fechamento por Escape. Mês do dashboard: troca para o mês anterior e recarga dos indicadores. Cores personalizadas: aplicação e restauração verificadas somente no navegador de QA.
- Sessões de QA: assinadas localmente para usuários dos fixtures; não houve alteração no banco. O login com senha válida e os fluxos de pagamento, criação de reserva e envio de mensagens não foram reexecutados.
- Smoke de desempenho no servidor de desenvolvimento: TTFB 4,5ms, FCP 264ms, LCP 344ms, CLS 0,03; INP não disponível nessa coleta. Não é benchmark de produção.
- Axe 4.12.1: zero violações detectadas no login e no dashboard nos modos claro e escuro, após correções de contraste e semântica. O contraste do KPI com gradiente permanece como checagem incompleta do axe; o produto usa branco sobre gradiente de `blue-600` a `blue-700`, cujos dois extremos foram conferidos. Resultados: [login](audit/adoption/axe-login.json), [painel claro](audit/adoption/axe-painel-light.json), [painel escuro](audit/adoption/axe-painel-dark.json). Isso não equivale a uma certificação completa de acessibilidade nem a uma passagem com leitor de tela.

## Evidências visuais

| Tela | 375px | 768px | 1440px |
| --- | --- | --- | --- |
| Login | [captura](audit/adoption/login-375.png) | [captura](audit/adoption/login-768.png) | [captura](audit/adoption/login-1440.png) |
| Painel | [captura](audit/adoption/painel-375.png) | [captura](audit/adoption/painel-768.png) | [captura](audit/adoption/painel-1440.png) |

As capturas usam dados de demonstração locais. A inspeção visual foi manual, comparando a linguagem dos componentes com as referências preservadas do kit. Não existe baseline anterior de pixels para todas as telas; a regressão automática de imagem é **inconclusiva**, e estas capturas passam a documentar o resultado atual.

Veredito do escopo visual inspecionado: **SHIP**, com os limites de cobertura acima. A imagem do [modo escuro](audit/adoption/painel-dark-1440.png) também foi registrada. Os fluxos externos e todas as telas de negócio não foram certificados por esta checagem.

O dump original continua sujeito ao impedimento de exclusão registrado no [relatório de migração](RELATORIO_MIGRACAO.md). Esta etapa não repetiu a operação bloqueada.
