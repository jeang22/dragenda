const NS = window.DrObrasDesignSystem_2722c5;
const { NavItem, Tabs, Pagination, Stepper } = NS;
function App(){const [p,setP]=React.useState(2);return(<div className="grid">
<span className="k">nav item</span><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,background:'var(--bg-surface)',borderRadius:20,padding:12}}><div><NavItem icon="layout-grid" label="Painel" active/><NavItem icon="ruler" label="Medições" count={5}/><NavItem icon="wallet" label="Financeiro" expandable/></div><div className="do-nav-group is-open"><NavItem icon="hard-hat" label="Obras" expandable expanded/><div className="do-nav-group__children"><NavItem level={2} label="Todas as obras" active/><NavItem level={2} label="Nova obra"/></div></div></div>
<span className="k">tabs</span><div style={{display:'flex',flexDirection:'column',gap:10}}><Tabs items={[{id:'a',label:'Todas',count:24},{id:'b',label:'Em andamento',count:18},{id:'c',label:'Atrasadas',count:3},{id:'d',label:'Concluídas',count:41}]}/><Tabs variant="line" items={[{id:'g',label:'Visão geral'},{id:'c',label:'Cronograma'},{id:'f',label:'Financeiro'},{id:'d',label:'Diário'}]}/></div>
<span className="k">pagination</span><Pagination page={p} pageCount={8} onChange={setP} summary="11–20 de 76 obras"/>
<span className="k">stepper</span><Stepper current={2} steps={['Dados gerais','Endereço','Orçamento','Equipe','Revisão']} onStepClick={()=>{}}/>
</div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
