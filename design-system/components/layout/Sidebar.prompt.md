Main app navigation — floating white panel with icon items and collapsible groups; use `collapsed` on tablet and `mode="drawer"` on mobile.

```jsx
<Sidebar
  brand={<><img src="assets/logo/drobras-mascot.png" width="40" height="44" alt="" /><b>Dr Obras</b></>}
  activeId="obras-todas"
  onNavigate={setPage}
  items={[
    { id: 'painel', label: 'Painel', icon: 'layout-grid' },
    { id: 'obras', label: 'Obras', icon: 'hard-hat', children: [
      { id: 'obras-todas', label: 'Todas as obras' }, { id: 'obras-nova', label: 'Nova obra' }, { id: 'cronograma', label: 'Cronograma' } ] },
    { id: 'medicoes', label: 'Medições', icon: 'ruler', count: 5 },
    { section: 'Gestão' },
    { id: 'financeiro', label: 'Financeiro', icon: 'wallet' },
  ]}
/>
```

- The group containing the active page opens automatically; the active child is a dark pill.
- Rail mode: clicking a group goes to its first child.
- Drawer mode closes itself after navigation.
