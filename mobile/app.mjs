import {el,btn,card,title,box,row,fine,label,inp,select,icon,group,modal,catalogPopup as popup,close,toast,read,save,day} from './ui.mjs'
import {routes,gradeKey,notice,fold} from './guide.mjs'
import {lookupButton,checkIndex} from './names.mjs'
import {mapView,openLayer} from './map.mjs'
import {studio} from './studio.mjs'
import {loadGuide,refreshGuide,autoDownload,offlineView,openPhotos,disconnect,regionalView,merge,verifyOffline} from './offline.mjs'
import {availablePhotos,openTopo} from './topo.mjs'
import {visibleGuide,isCurrent} from './visibility.mjs'
import {printPage,getBase,request} from './transport.mjs'

const main=document.querySelector('main'),nav=document.querySelector('nav')
const brand=document.querySelector('#brand')
const tabs=['Mapa','Skály','Offline','Deník','Výjezd']
let guide=visibleGuide(loadGuide()),tab=0,mode=0,detailId,scroll=0,filters={},selected=[],choosing=false
const find=id=>guide.items.find(r=>r.id===id)
const byKind=k=>guide.items.filter(i=>i.kind===k)
const attributes=i=>!i.stale&&Array.isArray(i.attributes)?i.attributes.filter(a=>
  a?.verified===true&&a.source===i.source&&Date.parse(a.checkedAt)<=Date.parse(i.checkedAt)&&
  a.definition?.kind===i.kind&&a.value!=null):[]
const values=a=>Array.isArray(a.value)?a.value:[a.value]
const fieldKey=d=>d.id+':'+d.revision
// Presets refer to choices, never to a stored copy of editorial field values.
const reference=async tuple=>{
  const data=new TextEncoder().encode(JSON.stringify(tuple))
  const hash=await crypto.subtle.digest('SHA-256',data)
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')
}
function options(){
  const grades=new Set(),fields=new Map(),limits=new Map()
  for(const item of guide.items){
    if(item.kind==='route'){
      grades.add(gradeKey(item))
      for(const value of item.gradeOrder||[]){
        grades.add(gradeKey({...item,grade:value}))
        limits.set(JSON.stringify([item.scale,value]),[item.scale,value])
      }
    }
    for(const a of attributes(item))if(a.definition.filter){
      const key=fieldKey(a.definition)
      for(const value of values(a))fields.set(JSON.stringify([key,value]),[key,value])
    }
  }
  return {grades,fields,limits}
}
function reconcile(selection){
  if(!selection.attributes&&!selection.grades&&!selection.range)return
  const {grades,fields,limits}=options()
  function keep(ok){if(!ok)selection.unavailable=true;return ok}
  if(selection.grades)selection.grades=selection.grades.filter(g=>keep(grades.has(g)))
  for(const [key,values] of Object.entries(selection.attributes||{})){
    selection.attributes[key]=values.filter(v=>keep(fields.has(JSON.stringify([key,v]))))
  }
  if(selection.range){
    const [scale,...bounds]=selection.range
    if(!keep(bounds.every(v=>limits.has(JSON.stringify([scale,v])))))delete selection.range
  }
}
async function encodePreset({grades=[],attributes={},range,...other}){
  const choices=[...grades.map(g=>['grade',g]),
    ...Object.entries(attributes).flatMap(([k,vs])=>vs.map(v=>['field',k,v]))]
  if(range)choices.push(['limit',range[0],range[1]],['limit',range[0],range[2]])
  return {...other,refs:await Promise.all(choices.map(reference))}
}
async function decodePreset({refs,...rest}){
  const result={...rest,attributes:{},grades:[]}
  if(!Array.isArray(refs))return {...result,unavailable:true}
  const {grades,fields,limits}=options()
  const choices=[...[...grades].map(g=>['grade',g]),...[...fields.values()].map(v=>['field',...v]),
    ...[...limits.values()].map(v=>['limit',...v])]
  const index=new Map()
  for(let i=0;i<choices.length;i+=100){
    await Promise.all(choices.slice(i,i+100).map(async v=>index.set(await reference(v),v)))
  }
  const bounds=[]
  for(const ref of refs){
    const [type,key,value]=index.get(ref)||[]
    if(type==='grade')result.grades.push(key)
    else if(type==='field')(result.attributes[key]??=[]).push(value)
    else if(type==='limit')bounds.push([key,value])
    else result.unavailable=true
  }
  if(bounds.length===2&&bounds[0][0]===bounds[1][0])result.range=[bounds[0][0],bounds[0][1],bounds[1][1]]
  else if(bounds.length)result.unavailable=true
  reconcile(result)
  return result
}
async function migratePresets(){
  const old=read('presets',[])
  if(!old.some(p=>!p.filters?.refs))return
  const updated=await Promise.all(old.map(async p=>p.filters?.refs?p:{name:p.name,filters:await encodePreset(p.filters||{})}))
  save('presets',updated)
}
function filtered(selection=filters){
  if(selection.unavailable)return []
  const rows=routes(guide.items,selection)
  const conditions=Object.entries(selection.attributes||{}).filter(([,v])=>v.length)
  if(!conditions.length)return rows
  const index=new Map(guide.items.map(i=>[i.id,i]))
  return rows.filter(r=>{
    const fields=[]
    for(let i=r;i;i=index.get(i.parentId))fields.push(...attributes(i))
    return conditions.every(([key,wanted])=>fields.some(a=>a.definition.filter&&fieldKey(a.definition)===key&&
      values(a).some(value=>wanted.includes(value))))
  })
}
const personal=studio({find,openRoute,render,go,all:()=>byKind('route')})
const warning=()=>box('warning',icon('warn'),'Přístup a omezení neověřeny')
const grade=r=>box('grade',r.grade||'—',fine(r.grade?r.scale||'Stupnice neověřena':'Bez údaje'))
const search=()=>btn([icon('logo'),filters.query||'Hledat oblast, skálu nebo cestu',icon('search')],showSearch,'search')
const photos=r=>availablePhotos(r,!guide.online)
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
  const viewer=document.querySelector('dialog.topo-viewer[open]')
  if(viewer){viewer.close();return true}
  if(modal.open){close();return true}
  if(detailId){detailId=null;render();main.scrollTop=scroll;return true}
  if(tab){go(0);return true}
  return false
}
function reset(){filters={};render()}
function showSearch(){
  const q=inp('Název cesty, skály, oblasti…',filters.query,'search'),results=box('stack')
  const scope=select([['','Všechny oblasti'],...byKind('sector').map(s=>[s.id,s.name])],filters.scope)
  scope.setAttribute('aria-label','Rozsah hledání')
  const lookup=()=>({query:q.value,scope:scope.value})
  function suggest(){
    results.replaceChildren(...routes(guide.items,lookup()).slice(0,8).map(r=>
      btn([r.name,fine([find(r.parentId)?.name,find(find(r.parentId)?.parentId)?.name].filter(Boolean).join(' · '))],()=>openRoute(r.id),'line')))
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
  const apply=btn('Zobrazit · '+filtered().length,()=>{close();render()},'primary')
  const extra=new Map()
  for(const item of guide.items)for(const a of attributes(item)){
    const d=a.definition,key=fieldKey(d)
    if(!d.filter)continue
    if(!extra.has(key))extra.set(key,{d,options:new Set()})
    for(const value of values(a))extra.get(key).options.add(value)
  }
  const custom=[...extra].map(([key,{d,options}])=>card(d.label+(d.unit?' ('+d.unit+')':''),
    box('chips',[...options].map(v=>{
      const selected=new Set(filters.attributes?.[key])
      const button=btn(String(v),()=>{
        const next=new Set(filters.attributes?.[key])
        if(!next.delete(v))next.add(v)
        filters.attributes??={}
        filters.attributes[key]=[...next]
        button.classList.toggle('primary',next.has(v))
        button.setAttribute('aria-pressed',String(next.has(v)))
        apply.textContent='Zobrazit · '+filtered().length
        render()
      },selected.has(v)?'primary':'')
      button.setAttribute('aria-pressed',String(selected.has(v)))
      return button
    }))))
  popup('Filtry',fine('Přesné zápisy · zvolte jednu nebo více hodnot'),box('chips',grades.map(g=>{
    const choice=btn(g,()=>{
      const set=new Set(filters.grades)
      if(!set.delete(g))set.add(g)
      filters.grades=[...set]
      choice.classList.toggle('primary',set.has(g))
      choice.setAttribute('aria-pressed',String(set.has(g)))
      apply.textContent='Zobrazit · '+filtered().length
      render()
    },filters.grades?.includes(g)?'primary':'')
    choice.setAttribute('aria-pressed',String(!!filters.grades?.includes(g)))
    return choice
  })),custom,row(btn('Vymazat',()=>{close();reset()}),apply),
    title('Rozmezí obtížnosti'),ranges.map(a=>a.node),
    title('Moje předvolby'),name,btn('Uložit filtr jako předvolbu',async()=>{
      if(name.value.trim())save('presets',[{name:name.value,filters:await encodePreset(filters)},...saved].slice(0,30))
      if(modal.open&&name.isConnected)showFilters()
    }),saved.map((p,i)=>row(btn(p.name,async()=>{
      const chosen=await decodePreset(p.filters)
      if(modal.open&&name.isConnected){filters=chosen;close();render()}
    }),
      btn('×',()=>{saved.splice(i,1);save('presets',saved);showFilters()},'','Smazat předvolbu'))))
}
function chips(){
  const remove=(text,fn)=>btn(text+' ×',()=>{fn();render()},'chip')
  const all=byKind('route')
  const missing=(filters.grades||[]).filter(g=>!all.some(r=>gradeKey(r)===g))
  if(filters.unavailable)missing.push('údaj již není k dispozici')
  if(filters.scope&&!find(filters.scope))missing.push('oblast nebo sektor')
  if(filters.rocks?.some(id=>!find(id)))missing.push('skála ve výřezu')
  if(filters.range){
    const [scale,lo,hi]=filters.range
    if(!all.some(r=>r.scale===scale&&r.gradeOrder?.includes(lo)&&
      r.gradeOrder.indexOf(hi)>=r.gradeOrder.indexOf(lo)))missing.push(filters.range.join(' · '))
  }
  return box('chips',btn([icon('layers'),'Filtry'],showFilters),
    !!missing.length&&box('warning','Nedostupné podmínky · '+missing.join(', ')),
    filters.unavailable&&remove('Nedostupná podmínka',()=>delete filters.unavailable),
    (filters.grades||[]).map(g=>remove(g,()=>filters.grades=filters.grades.filter(x=>x!==g))),
    Object.entries(filters.attributes||{}).map(([k,opts])=>opts.map(v=>remove(k.split(':')[0]+' · '+v,
      ()=>filters.attributes[k]=opts.filter(x=>x!==v)))),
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
  const field=(r,get)=>{
    const rock=find(r.parentId),sector=find(rock.parentId)
    return isCurrent([find(sector.parentId),sector,rock,r],guide.online)?get(r):'Neověřeno'
  }
  return card(title('Srovnání'),warning(),[
    ['Cesta',r=>r.name],['Stupeň',grade],['Délka',r=>field(r,x=>x.length!=null?x.length+' m':null)],
    ['Jištění',r=>field(r,x=>x.protection)],['Skála',r=>find(r.parentId)?.name],['Zdroj',r=>r.source]
  ].map(([label,fn])=>box('compare',fine(label),...pair.map(r=>box('',fn(r)??'Bez údaje')))))
}
function restrictionRow(item,current){
  const names={area:'Oblast',sector:'Sektor',rock:'Skála',route:'Cesta'}
  const instant=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('cs-CZ',{timeZoneName:'short'}):'Bez údaje'
  return box('rule',el('b',{},names[item.kind]+' · '+item.name),
    item.restrictions?.length?item.restrictions.map(rule=>{
      const n=notice(rule,current)
      return box('stack',el('strong',{},n.status,rule.conflict&&' · rozpor'),el('p',{},n.text),
        fine(n.source||'Zdroj neuveden'),fine('Od ',instant(n.from),' do ',instant(n.until)),
        fine('Kontrola ',instant(n.checkedAt),' · další kontrola ',instant(n.reviewAt)))
    }):fine('Neověřeno'))
}
function restrictionOverview(){
  const entries=new Map()
  for(const r of filtered()){
    const rock=find(r.parentId),sector=find(rock.parentId)
    const chain=[find(sector.parentId),sector,rock,r]
    for(const [index,item] of chain.entries()){
      if(!entries.has(item.id))entries.set(item.id,restrictionRow(item,isCurrent(chain.slice(0,index+1),guide.online)))
    }
  }
  popup('Přehled omezení',warning(),fine('Pouze aktuální výběr cest. Chybějící údaje nepotvrzují volný přístup.'),
    entries.size?[...entries.values()]:fine('Žádné cesty v tomto výběru.'))
}
// No editorial membership is stored in the guide, personal filters or diary.
// Recheck even a tap on an already visible row: revocation need not bump v.
let refreshCollections
function showCollections(){
  const content=box('stack')
  const version=guide.version
  let generation=0
  const active=()=>modal.open&&content.isConnected&&guide.online&&!guide.withdrawn&&guide.version===version
  async function load(tap){
    if(!active())return
    const serial=++generation
    content.replaceChildren(fine('Ověřuji vydání…'))
    try{
      const response=await request('/collections')
      if(serial!==generation||!active())return
      if(response.version!==version||!Array.isArray(response.collections))
        throw Error('Aktualizujte katalog.')
      const routes=new Map(guide.items.filter(x=>x.kind==='route'&&!x.stale&&
        x.rights?.online&&Date.parse(x.expiresAt)>Date.now()).map(x=>[x.id,x]))
      const entries=response.collections.filter(c=>
        Number.isSafeInteger(c?.id)&&c.id>0&&Number.isSafeInteger(c.revision)&&c.revision>0&&
        Array.isArray(c.ids)&&c.ids.length&&new Set(c.ids).size===c.ids.length&&c.ids.every(id=>routes.has(id)))
      if(tap&&entries.some(c=>c.id===tap.id&&c.revision===tap.revision&&c.ids.includes(tap.route))){
        openRoute(tap.route)
        return
      }
      const cards=entries.map(c=>card(title('Kolekce '+c.id),fine('Revize '+c.revision+' · cest '+c.ids.length),
        c.ids.map(id=>{
          const route=routes.get(id)
          return btn([grade(route),box('',route.name,fine(find(route.parentId).name))],
            ()=>load({id:c.id,revision:c.revision,route:id}),'line')
        })))
      content.replaceChildren(...(cards.length?[warning(),...cards]:[fine('Žádné vydané kolekce.')]))
      if(tap)content.prepend(fine('Kolekce se změnila. Vyberte cestu znovu.'))
    }catch{
      if(serial===generation&&active())content.replaceChildren(fine('Kolekce nelze ověřit. Zkontrolujte spojení a aktualizujte katalog.'))
    }
  }
  const refresh=()=>load()
  popup('Redakční kolekce',fine('Pouze online · pořadí podle redakce'),btn('Obnovit kolekce',refresh),content)
  refreshCollections=refresh
  modal.addEventListener('close',()=>{
    content.replaceChildren()
    if(refreshCollections===refresh)refreshCollections=null
  },{once:true})
  return refresh()
}
function liveMerges(){
  if(guide.withdrawn||!guide.merges?.length)return []
  const rows=new Map(guide.items.filter(x=>!x.stale).map(x=>[x.id,x]))
  return guide.merges.filter(link=>Date.now()<Date.parse(link.until)&&
    rows.get(link.source)?.revision===link.sourceRevision&&rows.get(link.target)?.revision===link.targetRevision)
}
function mergeNavigation(chain){
  const links=liveMerges()
  return chain.flatMap(item=>links.filter(link=>link.source===item.id||link.target===item.id).map(link=>{
    const original=link.source===item.id
    const other=find(original?link.target:link.source)
    const open=()=>{
      if(!liveMerges().includes(link))return toast('Vazba již není k dispozici.')
      if(other.kind==='route')return openRoute(other.id)
      filters={scope:other.id}
      go(1)
    }
    return box('noPrint',fine('Sloučeno · '+item.name),
      btn((original?'Hlavní záznam · ':'Původní záznam · ')+other.name,open,'chip'))
  }))
}
// A reviewed location may have no published descendants. Never create a route to display it.
function branchesWithoutRoutes(){
  if(mode!==0||filters.unavailable||filters.range||filters.grades?.length||
    Object.values(filters.attributes||{}).some(v=>v.length))return []
  const parents=new Set(guide.items.map(i=>i.parentId))
  const kinds={area:'Oblast',sector:'Sektor',rock:'Skála'}
  const q=fold(filters.query?.trim())
  return guide.items.flatMap(item=>{
    if(!kinds[item.kind]||parents.has(item.id)||filters.rocks&&!filters.rocks.includes(item.id))return []
    const chain=[item]
    while(chain.at(-1).parentId)chain.push(find(chain.at(-1).parentId))
    if(filters.scope&&!chain.some(r=>r.id===filters.scope))return []
    if(q&&!chain.some(r=>[r.name,...(r.aliases||[])].some(n=>fold(n).includes(q))))return []
    return card(fine(kinds[item.kind]+' · Bez vydaných cest'),title(item.name),warning(),
      chain.reverse().map(r=>box('rf-index',fine(r.name+' · '+r.source),
        fine((r.stale?'Neaktuální · ':'')+'Kontrola '+day(r.checkedAt)),
        r.restrictions?.length&&restrictionRow(r,isCurrent(chain,guide.online)))))
  })
}
function list(inMap=false){
  const partial=inMap?[]:branchesWithoutRoutes()
  const results=filtered()
  const matching=new Map(results.map(r=>[r.id,r]))
  const grouped=new Map(),secondary=new Set()
  for(const {source,target} of liveMerges()){
    // A name search or an old bookmark must still find the original record.
    if(!matching.has(source)||!matching.has(target))continue
    if(!grouped.has(target))grouped.set(target,[])
    grouped.get(target).push(matching.get(source))
    secondary.add(source)
  }
  const primary=results.filter(r=>!secondary.has(r.id))
  const rows=r=>{
    const others=grouped.get(r.id)
    return others?[routeRow(r),el('details',{},el('summary',{},'Další záznamy · '+others.length),
      others.map(routeRow))]:routeRow(r)
  }
  const rocks=byKind('rock').filter(k=>results.some(r=>r.parentId===k.id))
  return box('results',!inMap&&[
    search(),box('chips',byKind('area').map(a=>btn(a.name,()=>{
      filters.scope=a.id===filters.scope?null:a.id;delete filters.rocks;render()
    },a.id===filters.scope?'primary':''))),
    group(['Seznam','Fotografie','Porovnat'],mode,i=>{mode=i;render()}),chips(),
    box('rf-action-row',btn([icon('warn'),'Přehled omezení'],restrictionOverview,'chip'),
      guide.online&&!guide.withdrawn&&btn('Redakční kolekce',showCollections,'chip')),
    mode===2&&compare(),row(fine('CESTY · '+primary.length),btn(choosing?'Dokončit výběr':'Vybrat ✓',()=>{choosing=!choosing;render()})),
    selected.length>0&&card(row('Výběr · '+selected.length,btn('Zrušit',()=>{selected=[];render()})),
      box('chips',selected.map(id=>btn((find(id)?.name||'Nedostupné')+' ×',()=>{selected=selected.filter(x=>x!==id);render()}))),
      row(btn('Do plánu',()=>personal.addTrip(selected)),btn('Uložit offline',()=>go(2))))],
    !rocks.length&&!partial.length&&card('Žádné výsledky',btn('Vymazat filtry',reset)),
    partial,
    rocks.map(rock=>{
      const sector=find(rock.parentId)
      return box('card rf-rock',row(box('',fine(sector?.name),title(rock.name)),personal.bookmark(rock)),
        !inMap&&warning(),!inMap&&mode===1&&photoPanel(rock),
        primary.filter(r=>r.parentId===rock.id).map(rows))
    }),inMap?btn('Celý seznam',()=>go(1)):btn('Uložit offline',()=>go(2),'float'))
}

function photoPanel(rock, route) {
  const details = photos(rock)
  const current = details.find(p=>p.lines?.some(line=>line.verified === true && line.routeId===route?.id)) || details[0]
  if (!current) {
    const canFetch = guide.online && rock?.photos?.some(p=>
      p.verified===true && p.demo!==true && p.synthetic!==true && p.alt && p.author && p.license && p.rights?.online===true && !p.src)
    if (!canFetch) return box('rf-missing', fine('Topo a fotografie'), el('strong',{},'Bez podkladů'))
    return btn('Načíst fotografie', async()=>{
      await openPhotos(rock.id)
      guide=visibleGuide(loadGuide())
      render()
    }, 'chip')
  }
  const image=el('img',{src:current.src,alt:current.alt})
  const launch=btn([image,el('span',{},'Zvětšit topo')],()=>{
    const version=guide.version
    openTopo({rock,routes:byKind('route').filter(item=>item.parentId===rock.id),
      routeId:route?.id,photoId:current.id,offline:!guide.online,
      onSelect(id){ if(guide.version===version && find(id))openRoute(id) }})
  },'rf-thumb','Otevřít topo · '+rock.name)
  image.onerror=()=>launch.replaceWith(fine('Snímek nelze otevřít.'))
  return box('rf-gallery',launch,fine(current.author+' · '+current.license),fine(current.source))
}

// Build a separate text document. Never copy DOM from the guide or the diary.
function printSheet(chain,version,now){
  const [area,sector,rock,r]=chain
  const instant=value=>new Date(value).toLocaleString('cs-CZ',{timeZoneName:'short'})
  const fact=(label,value)=>el('div',{},el('dt',{},label),el('dd',{},value??'Bez údaje'))
  const kinds={area:'Oblast',sector:'Sektor',rock:'Skála',route:'Cesta'}
  return el('article',{id:'rf-print',lang:'cs'},
    el('p',{},'ROCKFIELD · Vydání ',version,' · Stav k ',instant(now)),
    el('h1',{},r.name),
    el('p',{},area.name,' / ',sector.name,' / ',rock.name),
    title('Přístup a omezení'),
    el('p',{className:'print-warning'},'Chybějící údaje neznamenají povolení vstupu. Před cestou znovu ověřte aktuální omezení.'),
    chain.map(i=>restrictionRow(i,true)),
    title('Údaje o cestě'),
    el('dl',{},
      fact('Obtížnost',r.grade&&[r.grade,' · ',r.scale||'Stupnice neověřena']),
      fact('Délka cesty',r.length!=null?r.length+' m':null),fact('Jištění',r.protection),
      fact('Výchozí místo',sector.approach),fact('Přístup',rock.access??sector.access),
      fact('Popis',r.description),fact('Sestup',r.descent??rock.descent)),
    title('Zdroje a platnost'),
    chain.map(i=>el('section',{},el('h3',{},kinds[i.kind],' · ',i.name,' · revize ',i.revision),
      el('p',{},i.source),el('p',{},'Kontrola ',instant(i.checkedAt),' · platnost do ',instant(i.expiresAt)))))
}
function canPrint(chain){
  return chain.length===4&&chain.every(i=>i?.rights?.online===true&&i.rights.print===true&&
    Date.now()<Date.parse(i.expiresAt))&&isCurrent(chain,guide.online)
}
let cancelPrint=()=>{}
async function printRoute(chain,button){
  cancelPrint()
  const version=guide.version,base=getBase()
  const active=()=>button.isConnected&&!document.querySelector('dialog[open]')&&navigator.onLine&&
    getBase()===base&&detailId===chain[3].id&&guide.version===version&&!guide.withdrawn&&canPrint(chain)
  try{
    if(!active())throw Error()
    // A dedicated read cannot join a refresh already started before the click.
    const data=await request('/sync?since=0&lite=1&compact=1')
    if(data.withdrawn||data.version!==version||data.deleted.length)throw Error()
    const snapshot=merge({version:0,items:[]},data)
    await verifyOffline(snapshot,data.offline)
    const {reviewAt,generatedAt}=data.offline.manifest
    const now=Date.now()
    if(!(Math.abs(now-Date.parse(generatedAt))<=60000))throw Error()
    const fresh=visibleGuide({...snapshot,reviewAt},now)
    const rows=chain.map(old=>fresh.items.find(i=>i.id===old.id))
    // Include all text, parent links, provenance, revisions and rights. Only media
    // may differ because the detail can have downloaded a photo independently.
    const record=({photos,...text})=>JSON.stringify(text)
    if(!active()||!canPrint(rows)||rows.some((i,n)=>record(i)!==record(chain[n])))throw Error()
    const sheet=printSheet(rows,version,now)
    // The Android print adapter reads asynchronously and may omit afterprint.
    const deadline=Math.min(now+30000,reviewAt==null?Infinity:Date.parse(reviewAt),
      ...rows.map(i=>Date.parse(i.expiresAt)),...rows.flatMap(i=>(i.restrictions||[]).flatMap(rule=>
        [Date.parse(rule.until),Date.parse(rule.reviewAt)])))
    const valid=()=>Date.now()<deadline&&active()&&canPrint(rows)
    if(!valid())throw Error()
    const events=new AbortController()
    const clear=()=>{
      sheet.remove()
      clearTimeout(timer)
      events.abort()
      cancelPrint=()=>{}
    }
    const timer=setTimeout(clear,deadline-Date.now())
    cancelPrint=clear
    const {signal}=events
    window.addEventListener('beforeprint',()=>{if(!valid())clear()},{signal})
    window.addEventListener('afterprint',clear,{signal})
    window.addEventListener('pagehide',clear,{signal})
    document.body.append(sheet)
    printPage()
  }catch{
    if(button.isConnected){
      cancelPrint()
      toast('Tisk nelze ověřit. Zkontrolujte připojení a obnovte katalog.')
    }
  }finally{
    // btn() re-enables its control once the async action has returned.
    setTimeout(()=>{
      if(button.isConnected&&document.activeElement===document.body)button.focus({preventScroll:true})
    },0)
  }
}

function detail(r){
  if(r?.kind!=='route')return card('Položka již není dostupná.',btn('Zpět',window.goBack))
  const rock=find(r.parentId),sector=find(rock.parentId),area=find(sector.parentId)
  const chain=[area,sector,rock,r]
  const current=isCurrent(chain,guide.online)
  const info=(key,value,record)=>el('details',{},el('summary',{},key),el('p',{},value??'Bez údaje'),
    record&&fine('Zdroj · ',record.source,' · změna ',day(record.changedAt),' · kontrola ',day(record.checkedAt)))
  const rules=chain.map((item,index)=>restrictionRow(item,isCurrent(chain.slice(0,index+1),guide.online)))
  const printable=canPrint(chain)
  const caution=el('details',{className:'caution',open:chain.some(it=>it.restrictions?.length)},
    el('summary',{},warning()),rules)
  const rockSelect=btn(rock.name+' ▾',()=>{
    popup('Změnit skálu',byKind('rock').filter(it=>it.parentId===sector.id).map(it=>
      btn(it.name,()=>{filters={scope:it.id};go(1)})))
  })
  const access=current ? rock.access??sector.access : null
  return box('rf-detail',
    box('row noPrint rf-crumb',btn('← Zpět',window.goBack),
      btn(sector.name,()=>{filters={scope:sector.id};go(1)}),rockSelect,personal.bookmark(r)),
    box('row rf-title',el('h1',{},r.name),grade(r)),
    caution,
      mergeNavigation(chain),
    !current&&fine(guide.online?'Aktuálnost údajů nelze ověřit.':'Bez připojení · aktuálnost nelze ověřit.'),
    box('rf-facts',box('noPrint',photoPanel(rock,r)),
      box('rf-fields',info('Přístup',access??'Neověřeno',rock.access!=null?rock:sector),info('Jištění',current?r.protection:'Neověřeno',r),
        info('Délka cesty',!current?'Neověřeno':r.length!=null?r.length+' m':null))),
    card(info('Výchozí místo',current?sector.approach:'Neověřeno',sector),
      info('Popis',current?r.description:'Neověřeno',r),info('Sestup',current?r.descent??rock.descent:'Neověřeno',r.descent!=null?r:rock)),
    chain.flatMap(i=>attributes(i).map(a=>card(info(i.name+' · '+a.definition.label,
      values(a).join(', ')+(a.definition.unit?' '+a.definition.unit:''),a)))),
    box('card rf-source',el('strong',{},'Zdroj · '+r.source),row('Změna zdroje',day(r.changedAt)),row('Kontrola',day(r.checkedAt)),row('Stažení',day(guide.downloadedAt))),
    box('noPrint',el('details',{},el('summary',{},'Změny v katalogu'),guide.changes?.length?guide.changes.map(c=>el('p',{},c)):'Bez srovnání'),
      box('chips',btn('Navrhnout opravu',()=>personal.report(r,'correction')),btn('Hlášení z terénu',()=>personal.report(r,'report')),
        btn('Přidat do plánu',()=>personal.addTrip([r.id])),printable&&btn('Tisk',e=>printRoute(chain,e.currentTarget))),
      fine(printable?'Tisk ověří oprávnění online. List obsahuje jen veřejný text bez médií a deníku.':
        'Tisk vyžaduje připojení, platné údaje a oprávnění pro celou cestu včetně oblasti, sektoru a skály.'),
      personal.history(r.id)),
    btn('+ Zapsat do deníku',()=>personal.edit(r.id),'float'))
}
function render(){
  cancelPrint()
  const sameDetail=detailId&&main.dataset.route===detailId
  const opened=sameDetail?[...main.querySelectorAll('details')].map(d=>d.open):[]
  const focused=sameDetail?[...main.querySelectorAll('summary')].indexOf(document.activeElement):-1
  const actions=document.querySelector('#actions')
  actions.replaceChildren()
  renderPage()
  main.dataset.route=detailId||''
  if(opened.length)main.querySelectorAll('details').forEach((d,i)=>{
    if(opened[i])d.open=true
    if(i===focused)d.querySelector('summary')?.focus({preventScroll:true})
  })
  const primary=main.querySelector('.float')
  if(primary)actions.append(primary)
}
function renderPage(){
  document.body.dataset.theme=read('theme','light')
  const field=document.body.dataset.theme==='sun'
  const toggle=btn('Terén',()=>{
    if(!field)save('previousTheme',document.body.dataset.theme)
    save('theme',field?read('previousTheme','light'):'sun')
    render()
    brand.querySelector('button').focus({preventScroll:true})
  },field?'primary':'chip',field?'Vypnout režim v terénu':'Zapnout režim v terénu')
  toggle.setAttribute('aria-pressed',String(field))
  brand.replaceChildren(el('b',{},'ROCKFIELD'),el('span',{},guide.online?'Katalog · '+guide.version:'Bez spojení'),toggle)
  nav.replaceChildren(...tabs.map((name,i)=>{
    const button=btn([icon(['map','rock','offline','book','flag'][i]),name],()=>go(i),tab===i?'current':'')
    if(tab===i)button.setAttribute('aria-current','page')
    return button
  }))
  main.className=tab===0&&!detailId?'onMap':''
  main.replaceChildren()
  if(detailId)return main.append(detail(find(detailId)))
  const pageHeader=row(el('h1',{},icon('logo'),tabs[tab]),btn(icon('profile'),personal.profile,'round','Profil a nastavení'))
  if(!guide.items.length&&tab<=1){
    main.className='rf-start'
    const configured=!!getBase()
    const heading=guide.online?'Katalog je prázdný':configured?'Katalog není dostupný':'Připojte průvodce'
    const description=guide.withdrawn?'Vydání pozastaveno. Podklady byly staženy z nabídky. Přístup a omezení nelze ověřit.':
      guide.online?'Ověřené skály a cesty se tu objeví po vydání.':
      configured?'Zkontrolujte připojení a zkuste znovu načíst katalog.':'Zadejte adresu serveru v profilu. Pro otevření průvodce účet nepotřebujete.'
    main.append(pageHeader,
      box('empty',icon(tab===0?'map':'rock'),title(heading),el('p',{},description),
        configured && lookupButton(),
        configured && btn('Obnovit katalog',refreshNow,'primary'),
          tab===0 && configured && btn('Mapa ČR a terén',()=>openLayer()),
        btn('Nastavit server',personal.profile,configured?'':'primary')),
      box('rf-kicker','Bez účtu'),box('card rf-shortcuts',
        btn([icon('book'),box('',el('strong',{},'Můj deník'),fine('Zápisy uložené v telefonu')),'›'],()=>go(3)),
        btn([icon('flag'),box('',el('strong',{},'Plán výjezdu'),fine('Vlastní seznam úkolů')),'›'],()=>go(4))))
    return
  }
  if(tab===0){
    const selectRocks=ids=>{filters.rocks=ids;render()}
    const matches=new Set(filtered({...filters,rocks:undefined}).map(r=>r.parentId))
    const restricted=filters.unavailable||filters.scope||filters.query||filters.range||filters.grades?.length||Object.values(filters.attributes||{}).some(v=>v.length)
    main.append(mapView({rocks:byKind('rock').filter(r=>!restricted||matches.has(r.id)),
      search:search(),filters:showFilters,choose:selectRocks,here:selectRocks,panel:list(true),
      online:guide.online,refresh:refreshNow,profile:personal.profile,showList:()=>go(1)}))
    return
  }
  main.append(pageHeader)
  if(tab===1)main.append(lookupButton(),list())
  if(tab===2){
    const container=box('offline')
    main.append(container)
    offlineView(container,guide,selected.length?selected:filtered().map(r=>r.id),()=>updateGuide(loadGuide(),true))
  }
  if(tab===3)main.append(personal.diary())
  if(tab===4)main.append(personal.trip())
}
async function refreshNow() {
  await sync()
  toast(guide.withdrawn?'Vydání pozastaveno':guide.online?'Katalog načten':'Katalog se nepodařilo načíst')
}
let updating=false
let expiryTimer
function updateGuide(raw,force=false){
  const next=visibleGuide(regionalView(raw))
  const changed=JSON.stringify(guide.merges)!==JSON.stringify(next.merges)||
    guide.region?.id!==next.region?.id||guide.withdrawn!==next.withdrawn||guide.version!==next.version||guide.online!==next.online||guide.items.length!==next.items.length||
    next.items.some((x,i)=>{
      const old=guide.items[i]
      return x.id!==old.id||x.revision!==old.revision||x.stale!==old.stale||
        ['online','offline','share','print'].some(key=>x.rights[key]!==old.rights[key])
    })
  if(changed||force){
    document.querySelector('dialog.topo-viewer[open]')?.close()
    if(modal.open&&modal.dataset.catalog)close()
  }
  guide=next
  if(changed||force){
    reconcile(filters)
    selected=selected.filter(find)
    personal.refreshPicker()
  }
  if(changed||force||detailId||next.redraw&&tab<=2)render()
  clearTimeout(expiryTimer)
  const now=Date.now()
  let deadline=Infinity
  function watch(time){
    const value=Date.parse(time)
    if(value>now)deadline=Math.min(deadline,value)
  }
  watch(raw.reviewAt)
  for(const link of raw.merges||[])watch(link.until)
  for(const item of raw.items){
    watch(item.expiresAt)
    for(const rule of item.restrictions||[]){watch(rule.from);watch(rule.until);watch(rule.reviewAt)}
  }
  if(Number.isFinite(deadline))expiryTimer=setTimeout(()=>updateGuide(loadGuide(),true),Math.min(2147483647,deadline-now))
}
async function sync(){
  if(updating||document.hidden)return
  updating=true
  try{
    const next=await refreshGuide()
    if(next.online)await autoDownload(next)
    updateGuide(loadGuide())
    void checkIndex(next.online&&!next.withdrawn&&next.hasLocalIndex)
    if(refreshCollections)await refreshCollections()
  }catch{
    updateGuide(disconnect(),true)
    void checkIndex(false)
  }finally{updating=false}
}
try{await migratePresets()}catch{toast('Předvolby se nepodařilo převést.')}
detailId=new URLSearchParams(location.hash.slice(1)).get('route')
render()
sync()
window.addEventListener('online',sync)
window.addEventListener('offline',()=>updateGuide(disconnect(),true))
document.addEventListener('visibilitychange',sync)
setInterval(sync,60000)
