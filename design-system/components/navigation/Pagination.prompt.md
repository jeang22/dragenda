Footer pagination for tables and lists; `compact` on mobile.

```jsx
<Pagination page={1} pageCount={3} summary="1–10 de 24 obras" onChange={setPage} />
<Pagination compact page={2} pageCount={5} onChange={setPage} />
```

- Current page = dark ink circle; prev/next are grey pills with "Anterior" / "Próxima".
- Collapses long ranges with "…".
