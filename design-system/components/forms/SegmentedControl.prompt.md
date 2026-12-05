Grey pill track with a white "lifted" segment for picking one of 2–6 short values (periods, currency, view mode).

```jsx
<SegmentedControl options={['Hoje', 'Ontem', 'Últimos 7 dias', 'Este mês']} defaultValue="Hoje" />
<SegmentedControl size="sm" options={['BRL', 'USD']} />
```

- Scrolls horizontally when it overflows (mobile) — no wrapping.
- `fullWidth` stretches segments evenly (mobile filter sheets).
- For navigation between filtered lists with counts, use `Tabs`.
