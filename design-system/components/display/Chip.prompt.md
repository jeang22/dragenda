Rounded chip for multi-select options (tags, disciplinas, categorias) and applied filters.

```jsx
<Chip selected onClick={toggle}>Estrutura</Chip>
<Chip onClick={toggle}>Elétrica</Chip>
<Chip variant="filter" onRemove={clear}>Status: Em andamento</Chip>
```

- Selected = blue tint + leading check. Unselected = white with hairline.
- Use `filter` chips next to the page title to show applied filters (users tested: filters are found faster as chips).
