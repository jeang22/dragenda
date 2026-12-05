Line icon from the bundled Lucide set — use for every glyph in DrObras UI (nav, buttons, inputs, table actions); never use emoji or hand-drawn SVG.

```jsx
<Icon name="hard-hat" />
<Icon name="bell" size={16} />
<Icon name="triangle-alert" color="var(--status-warning-dot)" title="Atenção" />
```

- Inherits `currentColor`; size 16 (dense/table), 18 (default), 20–24 (empty states, KPI headers).
- Stroke 1.75 is the brand weight. Keep icons outline-only; no filled variants.
- `IconNames` lists every available name. Raw SVGs live in `assets/icons/`.
