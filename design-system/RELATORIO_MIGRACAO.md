# Relatório de migração do design system

Data: 05/11/2026. Projeto: Studio Time. Origem: dump local `design-system-export` do Claude Design, com identidade DrObras.

Este documento registra a triagem e a integração inicial, quando a adoção visual ainda era optativa. Após a correção solicitada, o kit passou a ser aplicado no frontend; o estado atual e as verificações dessa etapa estão em [RELATORIO_ADOCAO_VISUAL.md](RELATORIO_ADOCAO_VISUAL.md). As decisões e limitações abaixo descrevem a primeira etapa.

## Leitura e classificação

Foram lidos 256 arquivos, totalizando 2.562.161 bytes, antes da primeira escrita. A leitura incluiu arquivos ocultos e aninhados, SVGs com metadados C2PA, binários de fontes e logos. Os três PNGs foram inspecionados visualmente. Não há arquivos de mesmo conteúdo por SHA-256, diretórios com versões alternativas, telas ou templates separados, uploads, thumbnails ou manifests avulsos. Os únicos metadados de bundle estão embutidos no próprio JS.

| Classe | Quantidade | Destino |
| --- | --- | --- |
| Canônico | 254 | `design-system/`; inclui referências visuais e lint |
| Derivado ou duplicado | 1 | `_ds_bundle.js`: descartado após comparar e gerar runtime local dos fontes |
| Interno da ferramenta | 1 | `SKILL.md`: entrypoint de instruções para Claude Design, não instalado como skill do projeto |

O [inventário completo](audit/inventory.json) registra cada arquivo individualmente, com classe, motivo, bytes, hash original e destino. Os fontes foram copiados integralmente, exceto a documentação de entrada, os caminhos/scripts dos HTMLs e uma correção de tipagem em `Toast.d.ts`, com hash de destino próprio. O JSX inline de cada HTML está preservado em `reference/examples/`.

## Comparações e conflitos

| Conflito ou candidato a duplicata | Comparação e decisão |
| --- | --- |
| 35 módulos JSX + `icon-data.js` versus `_ds_bundle.js` | Os 36 `sourceHashes` do cabeçalho do bundle coincidem com os primeiros 12 caracteres de SHA-256 dos arquivos-fonte. O bundle inicializa sem erros e expõe 40 entradas, incluindo helpers e dados internos. Nenhuma variante ou estado adicional está só no bundle; foram escolhidos os fontes editáveis e suas declarações. Não há evidência de versões distintas nem de uma versão mais recente. |
| SVGs versus `icon-data.js` | As 116 geometrias coincidem após normalizar espaços, elementos vazios e remover metadados C2PA apenas para comparação. SVGs são assets autônomos; o mapa de markup é necessário ao componente React. Ambos foram mantidos, com os metadados originais dos SVGs intactos. |
| `drobras-logo.png` versus `drobras-logo-sm.png` versus `drobras-mascot.png` | A inspeção mostra marca completa em duas resoluções e mascote recortado. São variantes de asset para usos distintos; os três foram preservados. |
| CSS/tipografia DrObras versus Studio Time | O export usa Geist, tokens globais e reset de `body`, links e foco. O app usa Schibsted Grotesk, Tailwind e temas por perfil. Decisão conservadora: dependência local com CSS de escopo explícito, sem alterar o entrypoint, rotas ou telas existentes. |
| Guia versus CSS | O guia cita título de card de 16px, enquanto `--type-card-title` aponta para 20px. `Card` usa diretamente `--text-h3` (16px). Foram mantidos os valores e o código efetivo, sem inventar uma unificação visual. |
| `DESIGN.md` Google Labs/Stitch | Busca por nome sem distinguir maiúsculas em toda a árvore: nenhum encontrado. Tokens CSS preservados como fonte disponível, sem fabricar um documento de origem. |
| Config `_adherence.oxlintrc.json` | Preservada integralmente em `lint/`. O frontend não possuía linter. Os seletores de aderência foram integrados ao ESLint por adaptador e testados, em vez de apenas renomear o arquivo ou deixar um comando não funcional. |
| Listas de props do lint versus `.d.ts` | O gerador não inclui atributos nativos herdados e gera seletores para interfaces que não são componentes. TypeScript valida as props dos componentes com herança DOM; lint mantém variantes e tokens. Aliases e componentes legados homônimos têm casos de teste. |
| `ToastProps.title` versus atributo DOM `title` | A verificação estrita revelou `ReactNode` incompatível com o `string` herdado de `HTMLAttributes`. Corrigido apenas o tipo base com `Omit<..., 'title'>`, mantendo o contrato e o runtime originais. O inventário registra o hash original e o corrigido. |
| React nos tipos da dependência local | O TypeScript seguia o symlink e buscava React a partir da pasta irmã. `preserveSymlinks: true` faz a resolução usar as dependências do frontend; não foi criada instalação duplicada de React na raiz ou no kit. O Vite já deduplica React no projeto. |
| HTMLs versus descarte do bundle interno | Os nove HTMLs são referências canônicas, sem conversão em telas do produto. Os caminhos de CSS e logos continuam válidos em `reference/cards/`; runtime e scripts agora são locais e reproduzíveis. Dependências externas React/Babel foram substituídas, preservando o JSX demonstrativo. |
| README e `SKILL.md` do export | As diretrizes de marca, conteúdo e uso foram resgatadas em `docs/guidelines.md`. Trechos antigos sobre estrutura inexistente e frontend sem integração foram substituídos pela documentação atual. Instruções de instalação de skill não foram incorporadas. |

## Integração entregue

- Dependência privada local `@studiotime/design-system`, API pública ESM e declarações TypeScript para componentes e tipos auxiliares.
- Módulo `frontend/src/design-system/index.ts` para importar a API e o CSS contido em `.studiotime-design-system`.
- Gerador `frontend/scripts/build-design-system.mjs` para CSS com escopo, runtime e nove scripts demonstrativos. Usa os fontes canônicos, sem recuperar código do bundle descartado.
- Configuração ESLint no frontend, regras originais preservadas e adaptador para o escopo real do produto. Severidade `warn`, sem impor os tokens DrObras aos componentes legados.
- Licenças OFL/ISC recuperadas dos repositórios oficiais de [Geist](https://github.com/vercel/geist-font/blob/main/OFL.txt) e [Lucide](https://github.com/lucide-icons/lucide/blob/main/LICENSE); avisos de React/ReactDOM incluídos pelo gerador no runtime.
- README da raiz e do frontend atualizados com arquitetura, comandos e links; relatório histórico de extração preservado com nota desta integração.

## Verificação

O typecheck inicial da aplicação passou antes das alterações. Os testes novos de runtime, CSS e lint foram executados antes da implementação e falharam pelas dependências/configuração ausentes, passando após a integração.

| Verificação executada | Resultado |
| --- | --- |
| `npm run ds:build` | CSS com escopo, runtime e nove scripts regenerados dos fontes canônicos |
| `npm run ds:check` | 5/5 testes passaram: inventário/integridade, referências locais, contenção dos seletores CSS, lint e compilação real do módulo de integração pelo Vite |
| `npm run lint` | Sem erros ou avisos no frontend |
| `npm run typecheck` | App e contrato do kit passaram; o contrato usa `strict: true`, `skipLibCheck: false` e casos negativos para variante, prop e ícone inválidos |
| `npm run build` | Produção e PWA gerados; 2.292 módulos transformados. Avisos de chunk acima de 700kB e import simultaneamente estático/dinâmico de `offlineLog.ts` foram mantidos, sem reestruturar o app |
| Leitura em navegador por `file://` | Nove HTMLs renderizaram em 700×460, sem imagens quebradas, requisições HTTP externas ou erros de execução. A galeria de ícones renderizou 116 SVGs. Evidência: [audit/browser-checks.json](audit/browser-checks.json) |
| Interações e tamanho móvel | Paginação avançou da página 2 para 3; seleção de aba mudou para “Em andamento”. A tabela em 390×844 passou para cards e manteve seleção, status, progresso, orçamento e ações em massa |
| Links e UTF-8 da documentação | Links Markdown locais conferidos; documentos decodificados em UTF-8, sem caracteres de substituição |
| Integridade antes da remoção | Todos os 256 hashes SHA-256 da origem foram reconferidos, sem alteração no export original |

A API pública tem 38 exports de runtime; `FieldShell` e `ICON_DATA`, expostos pelo bundle interno, permanecem detalhes de implementação nos módulos de origem. Os testes também compilam o módulo público e seu CSS separadamente: o build da SPA, que preserva as telas existentes, não depende de uma adoção visual fictícia.

O instalador npm informou 10 vulnerabilidades no conjunto de dependências (2 baixas, 7 moderadas e 1 alta). Não foi feita atualização geral ou `audit fix --force`; esta migração não inclui auditoria das dependências do produto. Backend, banco, pagamentos e WhatsApp não foram alterados nem exercitados.

## Limites preservados

Esta tarefa integra o kit e suas ferramentas; as telas existentes continuam com seus componentes e temas. Não foi realizada migração visual geral nem alterada a lógica de negócio do frontend/backend. As referências reproduzem os exemplos do export, que têm algumas grades fixas em telas estreitas. Dialog/Drawer mantêm o comportamento original de foco, sem garantia de focus trap; Tabs e SegmentedControl mantêm a navegação de teclado original. `Icon` concatena o `title` no SVG interno: use títulos estáticos confiáveis até uma revisão específica. Esses comportamentos não foram redesenhados durante a reorganização.

A configuração de aderência é para JS/TS/JSX/TSX e não analisa arquivos CSS. Imports por namespace não têm checagem de variantes no adaptador; a API TypeScript continua tipada. O inventário prova preservação do dump de entrada: mudanças intencionais futuras nos canônicos exigem atualizar a evidência de origem de forma explícita, sem apagar o histórico.

## Encerramento

Antes da remoção, os 256 hashes SHA-256 da origem foram reconferidos contra [audit/inventory.json](audit/inventory.json), sem divergência nem arquivo ausente. Em 13/11/2026 a pasta `design-system-export` foi apagada, como último passo. Uma tentativa anterior havia sido recusada pela política de execução; nesta execução a exclusão foi concluída. O frontend, o gerador e os HTMLs usam exclusivamente `design-system/`.
