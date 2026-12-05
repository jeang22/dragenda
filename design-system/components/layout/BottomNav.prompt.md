Mobile bottom tab bar — the 4 most-used destinations plus a raised central "+" for the main field action; everything else stays reachable through the sidebar drawer.

```jsx
<BottomNav value={page} onChange={setPage}
  items={[
    { id: 'painel', label: 'Painel', icon: 'layout-grid' },
    { id: 'obras', label: 'Obras', icon: 'hard-hat' },
    { id: 'diario', label: 'Diário', icon: 'notebook-pen' },
    { id: 'vistorias', label: 'Vistorias', icon: 'clipboard-check', badge: 2 },
  ]}
  action={{ label: 'Novo registro', onClick: openQuickAdd }}
/>
```

- Translucent white with blur; active = brand blue icon + label with a top indicator.
- Add `padding-bottom: calc(var(--bottom-nav-h) + env(safe-area-inset-bottom))` to the page so content isn't hidden.
- Hidden ≥768px (`hideOnDesktop`).
