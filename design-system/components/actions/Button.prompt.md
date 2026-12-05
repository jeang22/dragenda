Pill-shaped button for every action in DrObras; use `primary` once per view for the main CTA ("Nova obra"), `dark` for confirming inside panels ("Aplicar filtros", "Aprovar").

```jsx
<Button icon="plus">Nova obra</Button>
<Button variant="dark">Aplicar filtros</Button>
<Button variant="secondary" icon="download">Exportar</Button>
<Button variant="neutral">Limpar tudo</Button>
<Button variant="danger-soft">Excluir obra</Button>
```

- `primary` + `icon` → icon sits in a white circle on the left (brand signature, from the reference kit).
- Variants: primary · secondary · dark · soft · neutral · outline · ghost · accent (yellow, brand moments only) · destructive · danger-soft.
- Sizes: sm 32 · md 40 · lg 48. On mobile use `lg` + `fullWidth` for sticky footer actions.
- `loading` swaps the icon for a spinner and disables the button.
- Labels: verb-first, sentence case, Portuguese ("Salvar e continuar", not "SALVAR").
