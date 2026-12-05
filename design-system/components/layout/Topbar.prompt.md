Floating top bar of the admin shell — global search, live meta values, help/notification actions and the user menu.

```jsx
<Topbar
  onMenuClick={openNav}
  brand={<img src="assets/logo/drobras-mascot.png" height="36" alt="Dr Obras" />}
  search={<SearchField placeholder="Buscar obras, fornecedores…" shortcut="⌘K" />}
  meta={[{ label: 'Saldo em caixa', value: 'R$ 1.284.560,00' }, { label: 'Hora local', value: '17:42' }]}
  actions={<><IconButton icon="circle-help" label="Ajuda" variant="ghost" size="sm" /><IconButton icon="bell" label="Notificações" variant="ghost" size="sm" dot /></>}
  user={{ name: 'Marina Couto', role: 'Gestora de obras' }}
/>
```

- Desktop ≥1200: everything. Tablet: meta hides. Mobile <768: hamburger + brand + actions + avatar only (add a search IconButton with `className="do-only-mobile"`).
