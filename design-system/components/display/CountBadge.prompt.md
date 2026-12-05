Tiny rounded counter for nav items, tabs and the "Filtros 2" button.

```jsx
<CountBadge count={12} />
<CountBadge count={3} tone="danger" />
<Button variant="secondary" icon="sliders-horizontal">Filtros <CountBadge count={2} tone="brand" /></Button>
```

- `onbrand` = translucent white for use inside primary buttons / the highlight KPI.
- `accent` (yellow) only for "new" moments, never for errors.
