Tabs that switch between filtered views of the same list (with counts) or between sections of a page.

```jsx
<Tabs items={[
  { id: 'todas', label: 'Todas', count: 24 },
  { id: 'andamento', label: 'Em andamento', count: 18 },
  { id: 'atrasadas', label: 'Atrasadas', count: 3 },
  { id: 'concluidas', label: 'Concluídas', count: 41 },
]} defaultValue="todas" />
<Tabs variant="line" items={[{ id: 'geral', label: 'Visão geral' }, { id: 'cronograma', label: 'Cronograma' }, { id: 'financeiro', label: 'Financeiro' }]} />
```

- `pill` (default) sits at the top-left of a table card; counts are tabular and grey.
- `line` for detail pages (Obra → Visão geral / Cronograma / Financeiro / Diário).
- `chips` on mobile when horizontal space allows scrolling.
- All variants scroll horizontally on overflow instead of wrapping.
