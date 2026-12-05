const { KpiCard, StatGroup, Card, SegmentedControl } = window.DrObrasDesignSystem_2722c5;
function App(){return(<div>
<div className="kpis">
<KpiCard label="Obras ativas" value="18" delta={12.5} eyebrow="Hoje" rows={[{label:'Mês passado',value:'16'},{label:'Planejadas',value:'4'}]}/>
<KpiCard highlight label="Custo realizado" value="R$ 2,48 mi" delta={-3.1} deltaInvert eyebrow="No gráfico" rows={[{label:'Previsto',value:'R$ 2,56 mi'},{label:'Saldo',value:'R$ 812 mil'}]}/>
<KpiCard label="Medições pendentes" value="7" delta={-22} eyebrow="Semana" rows={[{label:'Valor',value:'R$ 384,9 mil'},{label:'Mais antiga',value:'6 dias'}]}/>
</div>
<StatGroup items={[{label:'Pendentes',value:'19',tone:'warning'},{label:'Aprovadas (7d)',value:'9'},{label:'Reprovadas (7d)',value:'2'},{label:'Tempo médio',value:'3h 12m'}]}/>
</div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
