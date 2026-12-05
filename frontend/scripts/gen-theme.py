# Gera src/agenda/profile/theme.generated.css (paletas semânticas + modo escuro) a partir das rampas claras de theme.css.
# Uso, na pasta frontend: python scripts/gen-theme.py
import re, io
def mix(a,b,t): return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def fmt(c): return ' '.join(str(v) for v in c)
SH=[50,100,200,300,400,500,600,700,800,900,950]
css=io.open('src/agenda/profile/theme.css',encoding='utf-8').read()
def ramp(theme,prefix):
    blk=re.search(r'\.%s-theme \{(.*?)\n\}'%theme,css,re.S).group(1)
    return {k:tuple(int(x) for x in re.search(r'--%s-%d: ([\d ]+);'%(prefix,k),blk).group(1).split()) for k in SH}
WHITE=(255,255,255)
sem={ # tailwind v3 light values
 'ok':{50:(236,253,245),100:(209,250,229),200:(167,243,208),300:(110,231,183),400:(52,211,153),500:(16,185,129),600:(5,150,105),700:(4,120,87),800:(6,95,70),900:(6,78,59),950:(2,44,34)},
 'bad':{50:(254,242,242),100:(254,226,226),200:(254,202,202),300:(252,165,165),400:(248,113,113),500:(239,68,68),600:(220,38,38),700:(185,28,28),800:(153,27,27),900:(127,29,29),950:(69,10,10)},
 'warn':{50:(255,251,235),100:(254,243,199),200:(253,230,138),300:(252,211,77),400:(251,191,36),500:(245,158,11),600:(217,119,6),700:(180,83,9),800:(146,64,14),900:(120,53,15),950:(69,26,3)},
}
out=[]
out.append('/* ===== GERADO por scripts/gen-theme (paletas semânticas e modo escuro) ===== */\n')
# semantic light
blk='\n'.join('  --%s-%d: %s;'%(n,k,fmt(v)) for n,r in sem.items() for k,v in r.items())
out.append(':is(.agenda-theme, .studio-theme, .barber-theme) {\n'+blk+'\n}\n')
def dark_sem(r,bg):
    d={}
    d[50]=mix(r[600],bg,.86);d[100]=mix(r[600],bg,.78);d[200]=mix(r[600],bg,.64);d[300]=mix(r[600],bg,.48)
    d[400]=r[500];d[500]=r[500];d[600]=mix(r[500],r[400],.5);d[700]=r[400];d[800]=r[300];d[900]=r[200];d[950]=r[100]
    return d
themes={'agenda':None,'studio':None,'barber':None}
for t in themes:
    n=ramp(t,'n'); b=ramp(t,'b')
    bg=n[950]
    dn={50:n[950],100:n[900],200:n[800],300:n[700],
        400:mix(n[500],n[300],.35),500:mix(n[400],n[300],.55),600:mix(n[300],n[200],.4),
        700:n[200],800:n[100],900:n[50],950:(252,252,252)}
    page=dn[50]; raised=dn[100]
    surface=mix(page,raised,.55)
    db={}
    db[50]=mix(b[600],page,.86);db[100]=mix(b[600],page,.78);db[200]=mix(b[600],page,.62);db[300]=mix(b[600],page,.45)
    db[400]=mix(b[600],WHITE,.1);db[500]=mix(b[600],WHITE,.08);db[600]=mix(b[600],WHITE,.14)
    db[700]=mix(b[600],WHITE,.5);db[800]=mix(b[600],WHITE,.65);db[900]=mix(b[600],WHITE,.78);db[950]=mix(b[600],WHITE,.88)
    hover=mix(b[600],WHITE,.24)
    lines=[]
    lines+=['  --n-%d: %s;'%(k,fmt(v)) for k,v in dn.items()]
    lines+=['  --b-%d: %s;'%(k,fmt(v)) for k,v in db.items()]
    for name,r in sem.items():
        d=dark_sem(r,page)
        lines+=['  --%s-%d: %s;'%(name,k,fmt(v)) for k,v in d.items()]
    lines.append('  --b-hover: %s;'%fmt(hover))
    lines.append('  --surface: %s;'%fmt(surface))
    sb=mix(page,(0,0,0),.3)
    lines+=['  --sb-bg: rgb(%s);'%fmt(sb).replace(' ',','),'  --sb-active-bg: rgb(255 255 255 / 0.08);','  --sb-active-border: transparent;','  --sb-hover: rgb(255 255 255 / 0.05);','  --sb-marker: rgb(%s);'%fmt(db[400]).replace(' ',','),'  --sb-border: rgb(%s);'%fmt(dn[200]).replace(' ',','),'  --sb-text: rgb(%s);'%fmt(dn[900]).replace(' ',','),'  --sb-muted: rgb(%s);'%fmt(dn[600]).replace(' ',',')]
    lines.append('  --page: rgb(%s);'%fmt(page).replace(' ',','))
    out.append('.%s-theme.ui-dark {\n%s\n}\n'%(t,'\n'.join(lines)))
# Site público: a cor "rosa" do site vira a cor da marca do perfil (html.site-<tema>)
for t in themes:
    b=ramp(t,'b')
    lines=['  --b-%d: %s;'%(k,fmt(v)) for k,v in b.items()]
    lines.append('  --b-on: 255 255 255;')
    for fam in ('rose','pink'):
        lines+=['  --c-%s-%d: var(--b-%d);'%(fam,k,k) for k in SH]
    out.append('html.site-%s {\n%s\n}\n'%(t,'\n'.join(lines)))
io.open('src/agenda/profile/theme.generated.css','w',encoding='utf-8').write('\n'.join(out))
print('ok')
