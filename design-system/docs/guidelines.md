# DrObras Design System

DrObras ("Dr Obras — Gestão e Controle") is a construction-project management product for Brazilian builders: obras, cronograma, medições, compras, fornecedores, equipe, diário de obra, vistorias and financeiro. This system targets its **admin dashboard** — modern, clean, data-dense on desktop and fully usable on mobile (no features dropped, only re-laid out).

## Sources
- Marca: o logotipo do DrObras (mascote engenheiro-doutor com capacete + wordmark + faixa "GESTÃO E CONTROLE"), de onde as cores foram amostradas. Cópias em `assets/logo/`.
- Layout, densidade e padrões de componente foram guiados por um estudo de caso de terceiros no Behance ("Monty"), usado só como referência de estilo. Essas imagens não foram incorporadas ao repositório.
- Não houve código nem Figma de origem.

## Content fundamentals
- Language: Brazilian Portuguese, sentence case everywhere ("Nova obra", "Aplicar filtros"). Never ALL CAPS except mono eyebrows ("HOJE", "MEDIÇÃO #0042").
- Voice: direct, operational, "você" implied; labels are verbs-first. No exclamation marks, no emoji.
- Numbers: pt-BR formatting — `R$ 1.284.560,00`, compact `R$ 2,48 mi` / `R$ 812 mil`, `62%`, dates `12/08/2026`, `há 2 h`.
- Subtitles state facts: "24 obras · 18 em andamento", "Atualizado às 17:42".
- Status vocabulary (fixed): Em andamento · Atrasada · Paralisada · Em análise · Planejamento · Concluída.

## Visual foundations
- **Colour**: navy-tinted neutrals; canvas `--bg-canvas #F3F4F8`, white surfaces, ink `--fg-1 #141824`. Brand blue `--blue-600 #0B63C7` (from the logo ribbon) for primary actions, active states and charts; yellow `--yellow-400 #FDB515` (hard hat) is a rare accent. Semantic: green success, orange warning, red danger, violet info.
- **Type**: Geist (UI) + Geist Mono (codes, IDs, eyebrows). Page title 28/600, card title 16/600, body 14, table 13, labels 12, micro 11. Tabular numerals for all figures. Mobile scales titles down via tokens.
- **Layout**: floating white sidebar (272px) and topbar (64px) on the grey canvas with 16px gaps; 12-col grid, 24px gutter, 32px safe area. Tablet → icon rail (76px). Mobile → hamburger drawer + bottom nav + tables become cards.
- **Shape**: pills for buttons/chips/segmented/tabs; 10px inputs; 20px cards; 24px dialogs; drawer floats with 12px inset.
- **Depth**: cards are flat (white on grey, no border/shadow). Shadows only for floating layers (dialog, drawer, toast, bulk bar) and the blue highlight KPI (`--shadow-brand`). Overlays are dark + 6px blur.
- **Signature details**: primary button with icon in a white circle; dark ink active nav pill; one blue-gradient highlight KPI per row; mono uppercase eyebrows; hatched "previsto" track behind progress.
- **Motion**: 120–280ms, ease-out; spring on switch thumb; press = scale .97; hover = one step darker / grey fill. Respects reduced motion. Loading = shimmer skeletons.
- **Imagery**: only the mascot/logo; no stock photos, no gradients beyond the brand KPI.

## Iconography
Lucide (v0.460, ISC), outline, stroke 1.75, `currentColor`. 116 SVGs copied to `assets/icons/` and embedded via the `Icon` component (`components/icons/icon-data.js`). No emoji, no icon font, no unicode glyph icons.

## Componentes de origem
- actions: Button, IconButton
- forms: Input, Select, Textarea, SearchField, Checkbox, Radio, Switch, SegmentedControl
- display: StatusPill, Chip, Tag, Delta, CountBadge, Avatar, ProgressBar, Card, KpiCard, StatGroup
- navigation: NavItem, Tabs, Pagination, Stepper
- feedback: Dialog, Drawer, Toast, ToastRegion, Tooltip, Skeleton
- data: DataTable, CellMain
- layout: Sidebar, Topbar, BottomNav, PageHeader
- icons: Icon

Intentional additions (not in the reference): Icon (Lucide wrapper), BottomNav (mobile requirement), ToastRegion (positioning).


Integração, comandos e referências: veja [README.md](../README.md). A marca DrObras é preservada como procedência; não substitui a marca ou os perfis do Studio Time.
