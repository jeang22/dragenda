# Design system do Studio Time

Kit React resgatado do Claude Design, originalmente criado para o **DrObras**. A marca, os exemplos de obras e os assets de origem foram preservados como referência. O Studio Time já usa Geist, os tokens do kit, controles arredondados e o novo layout no acesso e no painel. Os perfis Barbearia, Studio e Agenda mantêm sua nomenclatura, recursos, marca da empresa e conteúdo configurável.

## Uso no frontend

O frontend instala este diretório como dependência local `@studiotime/design-system` (`file:../design-system`). Clone/copie a raiz inteira: `frontend/` depende do diretório irmão. Não é necessário publicar um pacote.

```tsx
import { Button, Card, Input } from '@/design-system';

export function Formulario() {
  return (
    <section className="studiotime-design-system" aria-label="Novo agendamento">
      <Card title="Agendamento">
        <Input label="Cliente" required />
        <Button icon="calendar">Agendar</Button>
      </Card>
    </section>
  );
}
```

O módulo `frontend/src/design-system/index.ts` reexporta a API tipada e carrega `scoped.css`. O CSS só atua dentro de `.studiotime-design-system`, inclusive tokens, reset, links, foco e regras responsivas. Mantenha overlays dentro desse elemento: o kit original não usa portais.

Também é possível importar componentes e tipos diretamente de `@studiotime/design-system` e importar `@studiotime/design-system/scoped.css` separadamente. Tipos como `ButtonProps`, `DataTableColumn`, `IconName` e `Tone` estão na API pública. Importe componentes pelo índice; os caminhos internos não fazem parte da API.

`styles.css` preserva o estilo **global** original, usado apenas nas referências isoladas. Não o importe no entrypoint da SPA: redefine `body`, `a`, foco e variáveis genéricas como `--font-sans`. O entrypoint importa `scoped.css` e a adaptação `frontend/src/design-system/adoption.css`; as classes de escopo são aplicadas pelo layout do painel e por `authThemeClass()`. A marca DrObras não substitui a marca Studio Time ou a da empresa.

O login usa `Input`, `Button` e `Icon` reais. O painel usa `Topbar` e classes de navegação do kit; o dashboard usa `PageHeader`, `Card`, `KpiCard` e `IconButton`, com dados já carregados pela aplicação. A sidebar é flutuante no desktop, vira uma barra de ícones no tablet e um menu com atalhos inferiores no celular. O modo escuro e as cores personalizadas salvas continuam disponíveis.

`palette.generated.css` converte os tokens hexadecimais canônicos para os canais RGB usados pelo Tailwind. É regenerado por `ds:build`; não edite essa segunda representação à mão. Detalhes da adoção e evidências: [RELATORIO_ADOCAO_VISUAL.md](RELATORIO_ADOCAO_VISUAL.md).

## Estrutura e fontes da verdade

| Caminho | Responsabilidade |
| --- | --- |
| `components/<grupo>/` | 35 módulos JSX canônicos, declarações `.d.ts`, instruções de uso `.prompt.md` e CSS |
| `tokens/` | Cores, tipografia, espaçamento, efeitos, fontes e reset; fonte dos valores exportados |
| `fonts/`, `assets/` | Quatro fontes WOFF2, três PNGs de marca e 116 SVGs |
| `index.js`, `index.d.ts`, `package.json` | API React e TypeScript da dependência local |
| `styles.css` | Entrada original de CSS global para páginas isoladas |
| `scoped.css` | Artefato gerado para adoção sem alterar os temas existentes |
| `docs/guidelines.md` | Diretrizes visuais e editoriais resgatadas do export |
| `lint/adherence.oxlintrc.json` | Configuração original de aderência, consumida pelo adaptador ESLint |
| `reference/cards/` | Os nove HTMLs originais, com dependências locais corrigidas |
| `reference/examples/` | JSX demonstrativo extraído dos HTMLs, editável |
| `reference/scripts/`, `reference/runtime.js` | JS gerado dos exemplos e dos componentes canônicos |
| `licenses/` | Licenças das fontes e dos ícones de terceiros |
| `audit/inventory.json` | Classificação individual, origem, hash SHA-256 e destino de todos os 256 arquivos |
| `RELATORIO_MIGRACAO.md` | Comparações, decisões conservadoras, validações e limites |

Não havia `DESIGN.md` no dump, inclusive nos diretórios aninhados. Não foi inventado um documento Stitch/Google Labs: os valores oficiais deste kit são os CSS em `tokens/`. As instruções `.prompt.md` descrevem o uso; os componentes e suas declarações definem a API efetiva.

## Referências visuais offline

Abra [reference/index.html](reference/index.html) diretamente no navegador. React, ReactDOM, fontes, logos, CSS e scripts estão locais; não é necessário servidor, Babel ou conexão com CDN. Os exemplos mantêm os textos e as dimensões do export, inclusive suas limitações em telas estreitas.

## Comandos

Na pasta `frontend/`, depois de `npm ci`:

```bash
npm run ds:build    # regenera scoped.css, runtime e scripts dos exemplos
npm run ds:check    # inventário, integridade, referências, escopo e regras de lint
npm run lint        # lint de todos os fontes do frontend
npm run typecheck   # app e contrato TypeScript do kit
npm run build       # verificação de tipos e build de produção com PWA
```

Edite os fontes canônicos e regenere os artefatos com `ds:build`. Não edite `scoped.css`, `reference/runtime.js` ou `reference/scripts/` à mão. Os artefatos estão incluídos para os HTMLs abrirem mesmo sem instalar dependências.

## Aderência ao design system

O frontend não tinha lint configurado. `frontend/eslint.config.js` integra a configuração resgatada via `scripts/design-system-adherence.mjs`, usando ESLint para executar os seletores AST de `no-restricted-syntax` do export. A severidade original `warn` é mantida.

Regras de cores hexadecimais, valores `px`, fontes e variantes atuam nos arquivos que importam o kit por `@studiotime/design-system` ou `@/design-system`; imports nomeados com aliases são reconhecidos. Componentes legados com o mesmo nome não são tratados como componentes deste kit. Imports diretos de internos são sinalizados em todo o frontend. Imports por namespace não recebem validação de variantes pelo adaptador; prefira imports nomeados e mantenha o typecheck.

O export gerou listas de props que ignoram atributos DOM herdados, rejeitando usos válidos como `Button onClick`, `Input value` e `Checkbox checked`. Para componentes cujos `.d.ts` herdam atributos nativos, a validação de props fica com TypeScript; as restrições de variantes continuam ativas. Interfaces auxiliares como `DataTableColumn` não são componentes JSX. A regra original `react/forbid-elements` tem lista vazia e não proíbe nenhum elemento. Os metadados `x-omelette` ficam no arquivo original para procedência e não são configuração ESLint.

Os comentários legados `eslint-disable react-hooks/exhaustive-deps` são reconhecidos com o plugin React Hooks, sem habilitar uma nova política de hooks nesta migração. O lint de aderência não substitui o typecheck nem valida valores CSS de arquivos `.css`.
