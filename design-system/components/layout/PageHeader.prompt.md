Title row at the top of every page — title, a grey one-line context subtitle, and the page actions.

```jsx
<PageHeader
  title="Obras"
  subtitle="24 obras · 18 em andamento"
  actions={<><Button variant="secondary" icon="sliders-horizontal">Filtros</Button><Button icon="plus">Nova obra</Button></>}
/>
<PageHeader back={{ label: 'Obras', onClick: goBack }} title="Residencial Jardim Atlântico" subtitle={<><StatusPill tone="success">Em andamento</StatusPill> OB-2026-014</>} />
```

- Subtitle is factual context, not marketing: counts, period, last update.
- Primary CTA is the rightmost action. On mobile, actions wrap below the title.
