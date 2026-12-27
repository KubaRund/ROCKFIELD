import {el,btn,card,title,box,row,fine,label,inp,select,icon,group,modal,popup,close,toast,read,save,day} from './ui.mjs'
import {routes,gradeKey,notice,validLines} from './guide.mjs'
import {mapView} from './map.mjs'
import {studio} from './studio.mjs'
import {loadGuide,refreshGuide,autoDownload,offlineView,openPhotos,disconnect} from './offline.mjs'
import {printPage} from './transport.mjs'

const main=document.querySelector('main'),nav=document.querySelector('nav')
const brand=document.querySelector('#brand')
const tabs=['Mapa','Skály','Offline','Deník','Výjezd']
let guide=loadGuide(),tab=0,mode=0,detailId,scroll=0,filters={},selected=[],choosing=false
const find=id=>guide.items.find(r=>r.id===id)
const byKind=k=>guide.items.filter(i=>i.kind===k)
const filtered=()=>routes(guide.items,filters)
const personal=studio({find,openRoute,render,go,all:()=>byKind('route')})
const warning=()=>box('warning',icon('warn'),'Přístup a omezení neověřeny')
const grade=r=>box('grade',r.grade||'?',fine(r.scale||'Stupnice neověřena'))
const search=()=>btn([icon('logo'),filters.query||'Hledat oblast, skálu nebo cestu',icon('search')],showSearch,'search')
const photoOk=p=>p.verified===true&&p.rights?.[guide.online?'online':'offline']&&/^data:image\/(png|jpeg);base64,/i.test(p.src)
const photos=r=>(r?.photos||[]).filter(photoOk)
const loadPhotos=rock=>guide.online&&rock?.photos?.some(p=>!p.src)&&btn('Načíst fotografie',async()=>{
  await openPhotos(rock.id)
  guide=loadGuide()
  render()
})
function go(i){
  if(modal.open)close()
  detailId=null
  tab=i
  render()
  main.scrollTop=0
}
function openRoute(id){
  if(modal.open)close()
  if(!detailId)scroll=main.scrollTop
  detailId=id
  render()
  main.scrollTop=0
  if(read('history',true))save('recent',[id,...read('recent',[]).filter(x=>x!==id)].slice(0,10))
}
window.goBack=()=>{
  if(modal.open){close();return true}
  if(detailId){detailId=null;render();main.scrollTop=scroll;return true}
  if(tab){go(0);return true}
  return false
}
function reset(){filters={};render()}
function showSearch(){
  const q=inp('Název cesty, skály, oblasti…',filters.query,'search'),results=box('stack')
  const scope=select([['','Všechny oblasti'],...byKind('sector').map(s=>[s.id,s.name])],filters.scope)
  const lookup=()=>({query:q.value,scope:scope.value})
  function suggest(){
    results.replaceChildren(...routes(guide.items,lookup()).slice(0,8).map(r=>
      btn([r.name,fine(find(r.parentId)?.name)],()=>openRoute(r.id),'line')))
  }
  q.oninput=scope.onchange=suggest
  suggest()
  popup('Hledání',q,scope,btn('Zobrazit výsledky',()=>{filters=lookup();go(1)},'primary'),
    results,title('Nedávno otevřené'),read('recent',[]).map(find).filter(Boolean).map(r=>btn(r.name,()=>openRoute(r.id))),
    row(btn(read('history',true)?'Vypnout historii':'Zapnout historii',()=>{save('history',!read('history',true));showSearch()}),
      btn('Vymazat historii',()=>{save('recent',[]);showSearch()})))
  q.focus()
}
function showFilters(){
  const all=byKind('route'),grades=[...new Set(all.map(gradeKey))]
  const saved=read('presets',[]),name=inp('Název předvolby')
  const ranges=[]
  for(const r of all.filter(r=>r.scale&&r.gradeOrder?.length)){
    if(ranges.some(a=>a.key===r.scale))continue
    const values=r.gradeOrder.map(g=>[g,g])
    const lo=select(values),hi=select(values,r.gradeOrder.at(-1))
    ranges.push({key:r.scale,node:card(r.scale,row(label('Od',lo),label('Do',hi)),
      btn('Použít rozmezí',()=>{
        if(lo.selectedIndex>hi.selectedIndex)throw Error('Zkontrolujte pořadí stupňů')
        filters.range=[r.scale,lo.value,hi.value];close();render()
      }))})
  }
  popup('Filtry',fine('Přesné zápisy · zvolte jednu nebo více hodnot'),box('chips',grades.map(g=>
    btn(g,()=>{
      const set=new Set(filters.grades)
      if(!set.delete(g))set.add(g)
      filters.grades=[...set]
      render();showFilters()
    },filters.grades?.includes(g)?'primary':''))),
    row(btn('Vymazat',()=>{close();reset()}),btn('Zobrazit · '+filtered().length,()=>{close();render()},'primary')),
    title('Rozmezí obtížnosti'),ranges.map(a=>a.node),
    title('Moje předvolby'),name,btn('Uložit filtr jako předvolbu',()=>{
      if(name.value.trim())save('presets',[{name:name.value,filters},...saved].slice(0,30))
      showFilters()
    }),saved.map((p,i)=>row(btn(p.name,()=>{filters=p.filters;close();render()}),
      btn('×',()=>{saved.splice(i,1);save('presets',saved);showFilters()},'','Smazat předvolbu'))))
}
function chips(){
  const remove=(text,fn)=>btn(text+' ×',()=>{fn();render()},'chip')
  return box('chips',btn([icon('layers'),'Filtry'],showFilters),
    (filters.grades||[]).map(g=>remove(g,()=>filters.grades=filters.grades.filter(x=>x!==g))),
    filters.range&&remove(filters.range.join(' · '),()=>delete filters.range),
    filters.rocks&&remove('Výřez',()=>delete filters.rocks),
    filters.scope&&remove(find(filters.scope)?.name||'Nedostupné',()=>delete filters.scope),
    filters.query&&remove(filters.query,()=>delete filters.query),
    btn('Vymazat',reset))
}
function routeRow(r){
  const check=el('input',{type:'checkbox',checked:selected.includes(r.id),onchange(){
    selected=this.checked?[...selected,r.id]:selected.filter(id=>id!==r.id)
    render()
  }})
  check.setAttribute('aria-label','Vybrat '+r.name)
  return row((choosing||mode===2)&&check,
    btn([grade(r),r.name],()=>openRoute(r.id),'line'),personal.bookmark(r))
}
function compare(){
  const pair=selected.map(find).filter(Boolean)
  if(pair.length!==2)return fine('Vyberte přesně dvě cesty v seznamu.')
  return card(title('Srovnání'),warning(),[
    ['Cesta',r=>r.name],['Stupeň',grade],['Délka',r=>r.length!=null?r.length+' m':null],
    ['Jištění',r=>r.protection],['Skála',r=>find(r.parentId)?.name],['Zdroj',r=>r.source]
  ].map(([label,fn])=>box('compare',fine(label),...pair.map(r=>box('',fn(r)??'Bez údaje')))))
}
function list(inMap=false){
  const results=filtered()
  const rocks=byKind('rock').filter(k=>results.some(r=>r.parentId===k.id))
  return box('results',!inMap&&[
    search(),box('chips',byKind('area').map(a=>btn(a.name,()=>{
      filters.scope=a.id===filters.scope?null:a.id;delete filters.rocks;render()
    },a.id===filters.scope?'primary':''))),
    group(['Seznam','Fotografie','Porovnat'],mode,i=>{mode=i;render()}),chips(),
    mode===2&&compare(),row(fine('CESTY · '+results.length),btn(choosing?'Dokončit výběr':'Vybrat ✓',()=>{choosing=!choosing;render()})),
    selected.length>0&&card(row('Výběr · '+selected.length,btn('Zrušit',()=>{selected=[];render()})),
      box('chips',selected.map(id=>btn((find(id)?.name||'Nedostupné')+' ×',()=>{selected=selected.filter(x=>x!==id);render()}))),
      row(btn('Do plánu',()=>personal.addTrip(selected)),btn('Uložit offline',()=>go(2))))],
    !rocks.length&&card('Žádné výsledky',btn('Vymazat filtry',reset)),
    rocks.map(rock=>{
      const photo=photos(rock)[0]
      return card(row(fine(find(rock.parentId)?.name),personal.bookmark(rock)),title(rock.name),
        warning(),!inMap&&mode===1&&(photo?[el('img',{src:photo.src,alt:photo.alt}),fine(photo.author,' · ',photo.license)]:
          loadPhotos(rock)||fine('Fotografie chybí')),
        results.filter(r=>r.parentId===rock.id).map(routeRow))
    }),inMap?btn('Celý seznam',()=>go(1)):btn('Uložit offline',()=>go(2),'float'))
}

function topo(rock,r,index=0){
  const images=photos(rock)
  if(!images.length)return fine('Chybí podklady')
  const image=images[index]
  const paths=validLines(image,byKind('route').filter(route=>route.parentId===rock.id))
  const pic=el('img',{src:image.src,alt:image.alt})
  const layer=document.createElementNS('http://www.w3.org/2000/svg','svg')
  layer.setAttribute('viewBox','0 0 100 100')
  layer.setAttribute('preserveAspectRatio','none')
  const cover=box('cover',pic,layer)
  const frame=box('frame',cover)
  const legend=paths.map((path,i)=>{
    const line=document.createElementNS(layer.namespaceURI,'polyline')
    line.setAttribute('points',path.points.map(([x,y])=>[x*100,y*100].join(',')).join(' '))
    line.setAttribute('stroke',path.routeId===r.id?'#ffcd42':'white')
    line.setAttribute('stroke-width','1.4')
    line.setAttribute('stroke-dasharray',i%2?'3 1':'none')
    line.onclick=()=>openRoute(path.routeId)
    const n=document.createElementNS(layer.namespaceURI,'text')
    n.setAttribute('x',path.points[0][0]*100)
    n.setAttribute('y',path.points[0][1]*100)
    n.textContent=String(i+1)
    layer.append(line,n)
    return btn((i+1)+(i%2?' ┄ ':' ━ ')+find(path.routeId).name,()=>openRoute(path.routeId),path.routeId===r.id?'primary':'')
  })
  const zoom=inp('',1,'range'),opacity=inp('',100,'range')
  Object.assign(zoom,{min:1,max:4,step:.25,value:1})
  zoom.oninput=()=>cover.style.width=(zoom.value*100)+'%'
  const change=z=>{zoom.value=z;zoom.oninput()}
  opacity.oninput=()=>layer.style.opacity=opacity.value/100
  const area=card(frame,row(btn('−',()=>change(+zoom.value-.5)),label('Zvětšení',zoom),btn('+',()=>change(+zoom.value+.5))),
    box('chips',btn('Celek',()=>change(1)),btn('Větší plocha',e=>{
      const active=area.classList.toggle('full')
      e.currentTarget.textContent=active?'Zmenšit':'Větší plocha'
    }),btn('Uzamknout posun',e=>{
      const active=frame.classList.toggle('locked')
      e.currentTarget.textContent=active?'Odemknout':'Uzamknout posun'
    })),fine(image.author,' · ',image.license,' · ',day(image.takenAt)),
    paths.length?[btn('Linie zap/vyp',()=>layer.classList.toggle('off')),label('Krytí',opacity),box('chips',legend)]:fine('Bez ověřené linie'),
    box('chips',images.map((p,i)=>btn(el('img',{src:p.src,alt:p.alt,width:50}),()=>area.replaceWith(topo(rock,r,i)),i===index?'primary':''))))
  return area
}
function detail(r){
  if(!r)return card('Položka již není dostupná.',btn('Zpět',window.goBack))
  const rock=find(r.parentId),sector=find(rock?.parentId),area=find(sector?.parentId)
  const chain=[area,sector,rock,r].filter(Boolean)
  const info=(k,v)=>el('details',{},el('summary',{},k),el('p',{},v??'Bez údaje'))
  const rules=chain.map(i=>box('rule',el('b',{},i.name),
    i.restrictions?.length?i.restrictions.map(item=>{
      const n=notice(item,guide.online&&(!i.expiresAt||Date.now()<Date.parse(i.expiresAt)))
      return box('',n.status,item.conflict&&' · rozpor',el('p',{},n.text),fine(n.source,' · ',day(n.from),' – ',day(n.until),' · kontrola ',day(n.checkedAt)))
    }):fine('Neověřeno')))
  const printable=chain.every(i=>i.rights?.print)
  return box(printable?'printable':'',
    row(btn('← Zpět',window.goBack),btn(rock?.name||'Skály',()=>{filters={scope:sector?.id};go(1)}),personal.bookmark(r)),
    row(el('h1',{},r.name),grade(r)),
    box('caution',warning(),rules),
    box('noPrint',topo(rock,r),loadPhotos(rock)),
    card(info('Výchozí místo',sector?.approach),info('Přístup',rock?.access??sector?.access),info('Jištění',r.protection),
      info('Délka cesty',r.length!=null?r.length+' m':null),info('Popis',r.description),info('Sestup',r.descent??rock?.descent)),
    card('Zdroj · '+r.source,row('Změna zdroje',day(r.changedAt)),row('Kontrola',day(r.checkedAt)),row('Stažení',day(guide.downloadedAt))),
    box('noPrint',el('details',{},el('summary',{},'Změny v katalogu'),guide.changes?.length?guide.changes.map(c=>el('p',{},c)):'Bez srovnání'),
      box('chips',btn('Navrhnout opravu',()=>personal.report(r,'correction')),btn('Hlášení z terénu',()=>personal.report(r,'report')),
        btn('Přidat do plánu',()=>personal.addTrip([r.id])),printable&&btn('Tisk',printPage)),personal.history(r.id)),
    btn('+ Zapsat do deníku',()=>personal.edit(r.id),'float'))
}
function render(){
  document.body.dataset.theme=read('theme','light')
  brand.replaceChildren('ROCKFIELD   /   '+(guide.online?'Katalog · '+guide.version:'Bez spojení'))
  nav.replaceChildren(...tabs.map((name,i)=>btn([icon(['map','rock','offline','book','flag'][i]),name],()=>go(i),tab===i?'current':'')))
  main.className=tab===0&&!detailId&&guide.items.length?'onMap':''
  main.replaceChildren()
  if(detailId)return main.append(detail(find(detailId)))
  if(!guide.items.length&&tab<=1){
    main.append(row(el('h1',{},icon('logo'),tabs[tab]),btn(icon('profile'),personal.profile,'round','Profil a nastavení')),
      box('empty',icon('rock'),title(guide.online?'Katalog je prázdný':'Připojte průvodce'),
        el('p',{},guide.online?'Po vydání ověřených cest se zde zobrazí první položky.':
          'V telefonu zatím nejsou žádné podklady. Nastavte adresu serveru nebo zkontrolujte připojení.'),
        btn('Nastavit server',personal.profile,'primary'),btn('Obnovit katalog',sync)),
      card(title('Na výjezd i bez účtu'),fine('Své zápisy i seznam úkolů můžete používat už teď.'),
        row(btn('Můj deník',()=>go(3)),btn('Plán výjezdu',()=>go(4)))))
    return
  }
  if(tab===0){
    const selectRocks=ids=>{filters.rocks=ids;render()}
    main.append(mapView({rocks:byKind('rock'),search:search(),filters:showFilters,choose:selectRocks,here:selectRocks,panel:list(true)}))
    return
  }
  main.append(row(el('h1',{},icon('logo'),tabs[tab]),btn(icon('profile'),personal.profile,'round','Profil a nastavení')))
  if(tab===1)main.append(list())
  if(tab===2){
    const container=box('offline')
    main.append(container)
    offlineView(container,guide,selected.length?selected:filtered().map(r=>r.id),()=>{guide=loadGuide();render()})
  }
  if(tab===3)main.append(personal.diary())
  if(tab===4)main.append(personal.trip())
}
let updating=false
async function sync(){
  if(updating||document.hidden)return
  updating=true
  try{
    const next=await refreshGuide()
    if(next.online)await autoDownload(next)
    const changed=guide.version!==next.version||guide.online!==next.online||guide.items.length!==next.items.length
    guide=next
    if(changed||detailId||next.redraw&&tab<=2)render()
  }catch{
    guide=disconnect()
    render()
  }finally{updating=false}
}
detailId=new URLSearchParams(location.hash.slice(1)).get('route')
render()
sync()
window.addEventListener('online',sync)
window.addEventListener('offline',()=>{guide=disconnect();render()})
document.addEventListener('visibilitychange',sync)
setInterval(sync,60000)
