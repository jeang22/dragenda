const NS = window.DrObrasDesignSystem_2722c5;
const { Icon, IconNames } = NS;
function App(){return(<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(40px,1fr))',gap:6,background:'var(--bg-surface)',borderRadius:20,padding:16,color:'var(--fg-1)'}}>{IconNames.map(n=><span key={n} title={n} style={{display:'flex',alignItems:'center',justifyContent:'center',height:36}}><Icon name={n} size={20}/></span>)}</div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
