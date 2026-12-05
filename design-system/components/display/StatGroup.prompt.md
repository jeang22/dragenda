A single white strip of summary numbers above a list or report ("Pendentes 19 · Aprovadas 9 · Tempo médio 3h 12m").

```jsx
<StatGroup items={[
  { label: 'Medições pendentes', value: '19', tone: 'warning' },
  { label: 'Aprovadas (7d)', value: '9' },
  { label: 'Reprovadas (7d)', value: '2' },
  { label: 'Valor em análise', value: 'R$ 384.920,00' },
]} />
```

- Lighter than KPI cards: no deltas, no comparison rows. Use for list pages; KPI cards for the dashboard.
- `tone` colours only the number — use for the one value that needs action.
