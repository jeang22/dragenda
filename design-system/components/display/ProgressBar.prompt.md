Thin rounded bar for physical progress (avanço físico), budget consumption, checklist completion.

```jsx
<ProgressBar value={62} showValue />
<ProgressBar value={41} planned={58} showValue />   {/* lagging → orange */}
<ProgressBar value={96} tone="danger" size="sm" />  {/* budget almost exhausted */}
```

- `planned` draws the hatched "previsto" track; the fill is "realizado".
- Keep it in table cells at `sm`; pair with `showValue` so the number is readable without the bar.
