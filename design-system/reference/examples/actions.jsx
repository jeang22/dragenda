const { Button, IconButton } = window.DrObrasDesignSystem_2722c5;
function App(){return(<div className="grid">
<span className="k">primary</span><div className="row"><Button icon="plus">Nova obra</Button><Button>Salvar</Button><Button icon="plus" disabled>Nova obra</Button><Button loading>Salvando</Button></div>
<span className="k">dark</span><div className="row"><Button variant="dark">Aplicar filtros</Button><Button variant="dark" icon="check">Aprovar</Button></div>
<span className="k">secondary</span><div className="row"><Button variant="secondary" icon="download">Exportar</Button><Button variant="secondary" icon="sliders-horizontal">Filtros</Button><Button variant="outline">Pré-visualizar</Button></div>
<span className="k">soft / neutral</span><div className="row"><Button variant="soft" icon="check">Salvar e continuar</Button><Button variant="neutral">Limpar tudo</Button><Button variant="ghost">Cancelar</Button></div>
<span className="k">accent / danger</span><div className="row"><Button variant="accent" icon="hard-hat">Iniciar vistoria</Button><Button variant="destructive">Excluir</Button><Button variant="danger-soft">Excluir obra</Button></div>
<span className="k">sizes</span><div className="row"><Button size="sm" icon="plus">Pequeno</Button><Button icon="plus">Médio</Button><Button size="lg" icon="plus">Grande</Button></div>
<span className="k">icon button</span><div className="row"><IconButton icon="bell" label="Notificações" dot /><IconButton icon="circle-help" label="Ajuda" /><IconButton icon="pencil" label="Editar" variant="ghost" size="sm" /><IconButton icon="chart-column" label="Relatório" variant="ghost" size="sm" /><IconButton icon="ellipsis" label="Mais" variant="ghost" size="sm" /><IconButton icon="x" label="Fechar" variant="neutral" /><IconButton icon="plus" label="Adicionar" variant="primary" /><IconButton icon="arrow-right" label="Ir" variant="dark" /></div>
</div>);}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
