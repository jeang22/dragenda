const NS = window.DrObrasDesignSystem_2722c5;
const { Sidebar, Topbar, PageHeader, BottomNav, SearchField, IconButton, Button } = NS;
const items=[{id:'painel',label:'Painel',icon:'layout-grid'},{id:'obras',label:'Obras',icon:'hard-hat',children:[{id:'todas',label:'Todas as obras'},{id:'nova',label:'Nova obra'}]},{id:'medicoes',label:'Medições',icon:'ruler',count:5},{id:'fin',label:'Financeiro',icon:'wallet'}];
function App(){const [a,setA]=React.useState('todas');const [b,setB]=React.useState('obras');return(<div style={{display:'grid',gridTemplateColumns:'220px 1fr',gap:12,height:420}}>
<Sidebar style={{width:220}} items={items} activeId={a} onNavigate={setA} brand={<><img src="../../assets/logo/drobras-mascot.png" width="34" height="38" alt=""/><b style={{fontSize:15}}>Dr Obras</b></>}/>
<div style={{display:'flex',flexDirection:'column',gap:12,minWidth:0}}>
<Topbar search={<SearchField size="sm" placeholder="Buscar obras…"/>} actions={<><IconButton icon="circle-help" label="Ajuda" variant="ghost" size="sm"/><IconButton icon="bell" label="Notificações" variant="ghost" size="sm" dot/></>} user={{name:'Marina Couto',role:'Gestora de obras'}}/>
<PageHeader title="Obras" subtitle="24 obras · 18 em andamento" actions={<Button icon="plus" size="sm">Nova obra</Button>}/>
<div style={{marginTop:'auto',borderRadius:16,overflow:'hidden'}}><BottomNav position="relative" hideOnDesktop={false} value={b} onChange={setB} items={[{id:'painel',label:'Painel',icon:'layout-grid'},{id:'obras',label:'Obras',icon:'hard-hat'},{id:'diario',label:'Diário',icon:'notebook-pen'},{id:'vist',label:'Vistorias',icon:'clipboard-check',badge:2}]} action={{label:'Novo registro'}}/></div>
</div></div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
