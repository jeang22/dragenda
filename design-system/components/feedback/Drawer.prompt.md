Floating side panel (12px inset, 20px radius) that opens over a list to review one record without leaving the queue.

```jsx
<Drawer open={!!row} onClose={close} eyebrow="MEDIÇÃO #0042" title="Residencial Jardim Atlântico"
  headerActions={<><IconButton icon="chevron-up" label="Anterior" size="sm" /><IconButton icon="chevron-down" label="Próxima" size="sm" /></>}
  footer={<><Button variant="neutral">Reprovar</Button><Button variant="neutral">Pedir ajuste</Button><span className="do-spacer" /><Button variant="dark" icon="check">Aprovar</Button></>}>
  …details…
</Drawer>
```

- Eyebrow is the record code in mono caps; title is the human name.
- Body sections: status pill → two summary cards (`Card variant="subtle"`) → key/value list → activity.
- On mobile it slides up as a sheet; footer buttons stay sticky.
