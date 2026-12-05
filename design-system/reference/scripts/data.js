const NS = window.DrObrasDesignSystem_2722c5;
const { DataTable, CellMain, Avatar, StatusPill, ProgressBar, IconButton, Tabs, SearchField, Button, Pagination } = NS;
const rows = [{ id: 1, nome: "Residencial Jardim Atl\xE2ntico", cod: "OB-2026-014", st: "Em andamento", t: "success", av: 62, pv: 60, orc: "R$ 2.480.000,00" }, { id: 2, nome: "Galp\xE3o Log\xEDstico BR-101", cod: "OB-2026-009", st: "Atrasada", t: "warning", av: 41, pv: 58, orc: "R$ 5.120.000,00" }, { id: 3, nome: "Cl\xEDnica Santa Luzia", cod: "OB-2025-031", st: "Paralisada", t: "danger", av: 18, pv: 35, orc: "R$ 890.000,00" }];
function App() {
  const [sel, setSel] = React.useState([2]);
  const [sort, setSort] = React.useState({ key: "orc", dir: "desc" });
  return /* @__PURE__ */ React.createElement(
    DataTable,
    {
      rows,
      selectable: true,
      selected: sel,
      onSelectedChange: setSel,
      sort,
      onSortChange: setSort,
      toolbar: /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Tabs, { items: [{ id: "a", label: "Todas", count: 24 }, { id: "b", label: "Em andamento", count: 18 }, { id: "c", label: "Atrasadas", count: 3 }] }), /* @__PURE__ */ React.createElement(SearchField, { size: "sm", placeholder: "Buscar por nome ou c\xF3digo", style: { width: 220 } })),
      bulkActions: /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Button, { size: "sm", variant: "neutral", icon: "download" }, "Exportar"), /* @__PURE__ */ React.createElement(Button, { size: "sm", variant: "accent" }, "Arquivar")),
      columns: [{ key: "obra", header: "Obra", sortable: true, render: (r) => /* @__PURE__ */ React.createElement(CellMain, { title: r.nome, subtitle: r.cod, leading: /* @__PURE__ */ React.createElement(Avatar, { name: r.nome, shape: "rounded", size: "sm", tone: "neutral" }) }) }, { key: "st", header: "Status", render: (r) => /* @__PURE__ */ React.createElement(StatusPill, { tone: r.t }, r.st) }, { key: "av", header: "Avan\xE7o f\xEDsico", width: 150, render: (r) => /* @__PURE__ */ React.createElement(ProgressBar, { value: r.av, planned: r.pv, size: "sm", showValue: true }) }, { key: "orc", header: "Or\xE7amento", align: "right", numeric: true, sortable: true }, { key: "ac", header: "", actions: true, render: () => /* @__PURE__ */ React.createElement(IconButton, { icon: "ellipsis", label: "Mais a\xE7\xF5es", variant: "ghost", size: "sm" }) }]
    }
  );
}
ReactDOM.createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(App, null));
