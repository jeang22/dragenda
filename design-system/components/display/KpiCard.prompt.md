Dashboard metric card — label, big tabular value with `Delta`, optional comparison rows; `highlight` paints it in the blue brand gradient.

```jsx
<KpiCard label="Obras ativas" value="18" delta={12.5} eyebrow="HOJE"
  rows={[{ label: 'Mês passado', value: '16' }, { label: 'Planejadas', value: '4' }]} />
<KpiCard highlight label="Custo realizado" value="R$ 2,48 mi" delta={-3.1} deltaInvert eyebrow="NO GRÁFICO"
  rows={[{ label: 'Previsto', value: 'R$ 2,56 mi' }, { label: 'Saldo', value: 'R$ 812 mil' }]} />
```

- Use exactly one `highlight` per KPI row — it marks the metric the chart below is showing; clicking a KPI should switch the chart and move the highlight.
- Lay out in `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))` so it wraps on tablet/mobile; on phones, scroll horizontally with snap.
- Values use compact pt-BR formats: "R$ 2,48 mi", "R$ 812 mil", "18", "62%".
