Native dropdown styled as a DrObras control — forms, filter panels, and toolbar pills.

```jsx
<Select label="Responsável técnico" placeholder="Selecione" options={['Eng. Marina Couto', 'Eng. Rafael Lima']} />
<Select pill size="sm" prefix="Agrupar por" options={['Obra', 'Etapa', 'Fornecedor']} />
<Select pill size="sm" options={['Este mês', 'Últimos 7 dias', 'Hoje']} />
```

- Uses the native `<select>` so mobile gets the OS picker for free.
- Same states as `Input` (hover, focus ring, error, disabled).
- `options` accepts strings or `{ value, label, disabled }`.
