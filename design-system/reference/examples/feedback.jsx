const NS = window.DrObrasDesignSystem_2722c5;
const { Dialog, Drawer, Toast, Tooltip, Skeleton, Button, IconButton, Input, Select, StatusPill } = NS;
function App(){return(<div style={{display:'grid',gridTemplateColumns:'1.1fr 1fr',gap:16,alignItems:'start'}}>
<Dialog inline title="Enviar relatório" onClose={()=>{}} footer={<><Button variant="neutral">Cancelar</Button><Button variant="dark" icon="send">Enviar</Button></>}><Select label="Destinatários" options={['Cliente e fiscal da obra']}/><Input label="Assunto" placeholder="Ex.: Relatório semanal — Semana 32"/></Dialog>
<div style={{display:'flex',flexDirection:'column',gap:12}}>
<Toast tone="success" title="Medição aprovada" description="R$ 48.320,00 liberados." action={{label:'Desfazer'}} onClose={()=>{}}/>
<Toast tone="danger" title="Falha ao enviar" description="Verifique a conexão." onClose={()=>{}}/>
<div style={{display:'flex',gap:12,alignItems:'center',paddingTop:30}}><Tooltip open content="Exportar CSV"><IconButton icon="download" label="Exportar CSV"/></Tooltip><StatusPill tone="info">Em análise</StatusPill></div>
<div style={{background:'var(--bg-surface)',borderRadius:20,padding:16,display:'flex',gap:12,alignItems:'center'}}><Skeleton circle height={36}/><div style={{flex:1}}><Skeleton lines={2} height={10}/></div></div>
</div></div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
