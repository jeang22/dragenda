const { Input, Select, SearchField, Textarea, Checkbox, Radio, Switch, SegmentedControl } = window.DrObrasDesignSystem_2722c5;
function App(){return(<div className="wrap">
<Input label="Nome da obra" required placeholder="Ex.: Residencial Atlântico" />
<Input label="Orçamento previsto" prefix="R$" defaultValue="2.480.000,00" />
<Input label="CNPJ" error="CNPJ inválido" defaultValue="12.345.678/0001" />
<Select label="Responsável técnico" placeholder="Selecione" options={['Eng. Marina Couto','Eng. Rafael Lima']} />
<Input label="Área construída" suffix="m²" defaultValue="1.240" />
<Input label="Código" disabled defaultValue="OB-2026-014" />
<div className="row"><SearchField placeholder="Buscar obras, fornecedores…" shortcut="⌘K" style={{width:300}} /><Select pill size="sm" prefix="Agrupar por" options={['Obra','Etapa']} /><SegmentedControl options={['Hoje','Ontem','7 dias','Este mês']} defaultValue="Hoje" size="sm" /></div>
<div className="row"><Checkbox label="Mostrar arquivadas" defaultChecked /><Checkbox label="Somente atrasadas" /><Checkbox indeterminate aria-label="parcial" /><Radio name="t" label="Residencial" defaultChecked /><Radio name="t" label="Comercial" /><Switch label="2FA" defaultChecked /><Switch /></div>
</div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
