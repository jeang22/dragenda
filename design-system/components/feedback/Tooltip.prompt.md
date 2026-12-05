Dark hint bubble on hover/focus — explain icon buttons and truncated values.

```jsx
<Tooltip content="Exportar CSV"><IconButton icon="download" label="Exportar CSV" variant="ghost" /></Tooltip>
<Tooltip placement="bottom" wrap content="Avanço físico medido na última vistoria (12/08).">62%</Tooltip>
```

- Touch devices have no hover: never hide essential info in a tooltip.
