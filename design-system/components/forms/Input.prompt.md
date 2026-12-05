Labelled text input for every form field in DrObras (obra name, valores, datas); use `prefix`/`suffix` for units.

```jsx
<Input label="Nome da obra" required placeholder="Ex.: Residencial Jardim Atlântico" />
<Input label="Orçamento previsto" prefix="R$" placeholder="0,00" inputMode="decimal" />
<Input label="Área construída" suffix="m²" />
<Input label="CNPJ" error="CNPJ inválido" defaultValue="12.345.678/0001" />
```

- Label sits above in 12px grey; required adds a red asterisk. Error text replaces hint.
- States: default · hover · focus (blue border + soft ring) · error · disabled (grey fill).
- `pill` for toolbar inputs; `filled` for grey search-like fields. Prefer `SearchField` for search.
