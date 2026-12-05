Small change pill next to a KPI value ("↑ 4,2%"); colour follows whether the change is good, not its sign.

```jsx
<Delta value={4.2} />            {/* green ↑ */}
<Delta value={-19} />            {/* red ↓ */}
<Delta value={12} invert />      {/* custo subiu → red ↑ */}
<Delta value={8} onBrand />      {/* on the blue highlight KPI */}
```

- Decimal separator is a comma (pt-BR).
- `invert` for cost / delay metrics where down is good.
