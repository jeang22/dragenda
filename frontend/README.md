# Studio Time: frontend

SPA React 18 + Vite + Tailwind + react-router 7, instalável como PWA. Contém o painel da empresa, o site
público de agendamento, as páginas de avaliação e o totem de autoatendimento.

## Desenvolvimento

```bash
cp .env.example .env     # VITE_DEV_API_TARGET aponta para o backend (padrão http://localhost:5053)
npm install
npm run dev              # http://localhost:5173  (proxy /api -> backend)
npm run typecheck        # app + contrato TypeScript do design system
npm run lint             # aderência ao kit nos consumidores, preservando o legado
npm run ds:build         # regenera CSS de escopo e referências offline
npm run ds:check         # inventário, assets, CSS e regras de aderência
npm run build            # tsc --noEmit + vite build; saída em dist/
```

Em produção sirva `dist/` atrás de um proxy que encaminhe `/api` para o backend (mesma origem),
ou defina `VITE_API_URL` com a URL da API antes do build.

## Estrutura

```
src/
├── config/product.ts        nome, rotas base e perfis de cadastro do produto
├── agenda/                  painel
│   ├── profile/             profiles.ts (perfis), terms.ts (nomenclatura ativa), theme.css
│   ├── config/menu.ts       monta o menu conforme o perfil
│   ├── layouts/, pages/, ui/, hooks/, api/, services/
│   └── router.tsx           rotas do painel
├── pages/                   login, cadastro, recuperação de senha, site público, avaliações
├── totem/                   autoatendimento
│   ├── router.tsx           /totem/:companyId/:totemSlug
│   ├── base/                runtime, gate de vínculo, tela ociosa, teclado
│   ├── agenda/              telas de check-in, agendamento e avaliação
│   ├── public/, offline/    ativação, sessão do dispositivo, cache offline
├── services/, utils/, components/, contexts/, pwa/
└── router.tsx               roteador raiz
```

## Como o perfil funciona

1. O backend devolve `segment` no login e `profile` em `GET /api/public/agenda/:id/ui`.
2. `setActiveProfile(segment)` (em `agenda/profile/terms.ts`) define o perfil da sessão antes de renderizar.
3. Os componentes leem a nomenclatura de `T` (por exemplo `T.professionals`, `T.theSpecialist`) e o conteúdo
   padrão de `getActiveProfile()`. O tema é uma classe CSS no layout do painel.
4. O conteúdo que a empresa edita (textos, fotos, cores do site) sempre tem prioridade sobre o padrão do perfil.

## Totem

Fluxo: o admin cria o totem em *Totens*, coloca-o online e abre o link de acesso no aparelho.
O totem faz o vínculo automático, funciona offline com cache e usa os módulos habilitados em
*Personalizar* (check-in, agendamento, avaliação). O navegador comum não executa o totem: instale o PWA
ou use o app Android.

## Design system local

`@studiotime/design-system` é instalado de `../design-system`, sem publicação externa. Preserve os dois diretórios ao clonar/copiar o projeto. O kit já está aplicado no login, no layout compartilhado do painel e no dashboard, com Geist e tokens canônicos. A nomenclatura por perfil e a marca configurada pela empresa permanecem disponíveis. `main.tsx` carrega o CSS com escopo e `src/design-system/adoption.css` adapta os componentes existentes; `palette.generated.css` deriva a paleta Tailwind dos tokens em `ds:build`.

Para componentes novos, importe de `@/design-system` e mantenha-os dentro de `className="studiotime-design-system"` (o layout do painel já fornece esse escopo). Veja [o relatório da adoção visual](../design-system/RELATORIO_ADOCAO_VISUAL.md).

API, diretrizes, regeneração e limites do lint: [design-system/README.md](../design-system/README.md). Para comparação visual, abra [reference/index.html](../design-system/reference/index.html) no navegador, sem servidor nem CDN.
