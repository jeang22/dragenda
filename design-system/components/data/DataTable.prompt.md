The list/report table for every index page (obras, medições, fornecedores, compras); becomes a card list on narrow containers so mobile keeps every column.

```jsx
<DataTable
  rowKey="id"
  selectable selected={sel} onSelectedChange={setSel}
  sort={sort} onSortChange={setSort}
  onRowClick={openDrawer}
  toolbar={<><Tabs items={tabs} /><SearchField size="sm" placeholder="Buscar por nome ou código" /></>}
  bulkActions={<><Button size="sm" variant="neutral">Exportar</Button><Button size="sm" variant="accent">Arquivar</Button></>}
  columns={[
    { key: 'obra', header: 'Obra', primary: true, sortable: true, render: (r) => <CellMain title={r.nome} subtitle={r.codigo} leading={<Avatar name={r.nome} shape="rounded" size="sm" tone="neutral" />} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusPill tone={r.tone}>{r.status}</StatusPill> },
    { key: 'avanco', header: 'Avanço físico', width: 180, wideOnMobile: true, render: (r) => <ProgressBar value={r.avanco} planned={r.previsto} size="sm" showValue /> },
    { key: 'orcamento', header: 'Orçamento', align: 'right', numeric: true, sortable: true },
    { key: 'acoes', header: '', actions: true, render: () => <IconButton icon="ellipsis" label="Mais ações" variant="ghost" size="sm" /> },
  ]}
  rows={obras}
  footer={<Pagination page={1} pageCount={3} summary="1–10 de 24" />}
/>
```

- Header row: grey 12px labels on `--bg-subtle`, sortable headers show ⇅ (brand arrow when active).
- Numbers right-aligned with tabular numerals; codes in mono (`CellMain` subtitle).
- Bulk bar is dark and floats at the bottom of the table so it can't be missed.
- Mobile: first/`primary` column becomes the card title, `actions` column top-right, others in a 2-col label/value grid.
