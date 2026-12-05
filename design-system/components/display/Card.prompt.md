White 20px-radius panel on the grey canvas — wrap every content block (charts, tables, forms) in one.

```jsx
<Card title="Evolução físico-financeira" subtitle="Previsto × realizado · 2026" actions={<SegmentedControl size="sm" options={['Físico', 'Financeiro']} />}>
  …chart…
</Card>
<Card variant="subtle" padding="sm">Resumo</Card>
<Card title="Zona de risco" footer={<Button variant="danger-soft">Excluir obra</Button>} />
```

- No border, no shadow by default: separation comes from white-on-grey contrast.
- Use `outlined` when the card sits on white (dialogs, drawers); `subtle` for inner grey wells.
