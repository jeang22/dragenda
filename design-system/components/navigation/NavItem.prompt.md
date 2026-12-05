One row of the sidebar menu; usually rendered for you by `Sidebar`, use directly only for custom menus.

```jsx
<NavItem icon="layout-grid" label="Painel" active />
<NavItem icon="hard-hat" label="Obras" expandable expanded />
<NavItem level={2} label="Todas as obras" active />
<NavItem icon="clipboard-check" label="Vistorias" count={4} />
```

- States: default · hover (grey fill) · active (dark ink pill, white text) · group open (semibold + chevron flipped).
- Level-2 items are 34px tall, 13px, grey; the active one is also a dark pill.
