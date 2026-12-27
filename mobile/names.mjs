import {box,row,btn,el,fine,title,inp,label,card,popup,modal,close,day,toast} from './ui.mjs'
import {getBase,request} from './transport.mjs'
import {fold} from './guide.mjs'

// A separate, online-only OSM lookup. Nothing enters guide state or personal storage.
let active,revision,timer,serial=0
function local(){
  return /^https?:\/\/(?:127\.0\.0\.1|localhost|10\.0\.2\.2)(?::\d+)?$/.test(getBase())
}
function clear(){
  clearTimeout(timer)
  revision=null
  serial++
  if(active?.isConnected){
    active.replaceChildren()
    if(modal.open)close()
  }
  active=null
  document.querySelectorAll('.rf-names').forEach(x=>x.hidden=true)
}
function available(){
  return local()&&!document.hidden&&navigator.onLine!==false
}
export function lookupButton(){
  const b=btn('Místní rejstřík skal',open,'rf-names')
  b.hidden=!revision
  return b
}
export async function checkIndex(online){
  if(!online||!available())return clear()
  const id=++serial
  try{
    const data=await request('/names?summary=1')
    if(id!==serial)return
    if(!available()||!(Date.parse(data.until)>Date.now())||!data.revision)return clear()
    if(data.revision!==revision)clear()
    revision=data.revision
    clearTimeout(timer)
    timer=setTimeout(clear,Math.min(2147483647,Date.parse(data.until)-Date.now()))
    document.querySelectorAll('.rf-names').forEach(x=>x.hidden=false)
  }catch{if(id===serial)clear()}
}
function address(url){
  if(!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[a-zA-Z0-9_/-]+$/.test(url))return fine('Adresa není dostupná.')
  return globalThis.Rockfield?fine('Adresa ke zkopírování · ',el('span',{},url)):
    fine(el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},url))
}
function source(r){
  return el('details',{},el('summary',{},'Zdroj · verze '+r.version),
    address(r.source_url),fine('Úprava v OSM · '+day(r.last_edit)+' · sada změn '+r.last_changeset))
}
function show(data){
  const q=inp('Oblast, skála nebo nástup','','search')
  const entries=box('stack')
  const status=fine()
  status.setAttribute('role','status')
  const children=new Map()
  for(const r of data.rows){
    if(!children.has(r.parent_osm_id))children.set(r.parent_osm_id,[])
    children.get(r.parent_osm_id).push(r)
  }
  const sorted=id=>(children.get(id)||[]).sort((a,b)=>a.name.localeCompare(b.name,'cs'))
  const draw=()=>{
    const query=fold(q.value.trim())
    const matches=r=>fold(r.name).includes(query)
    let count=0,total=0
    const list=sorted(null).flatMap(area=>{
      const crags=sorted(area.osm_id).flatMap(rock=>{
        const match=matches(area)||matches(rock)
        const starts=sorted(rock.osm_id).filter(r=>match||matches(r))
        if(!match&&!starts.length)return []
        count++
        total+=starts.length
        return el('details',{open:!!query&& !match},el('summary',{},rock.name+' · '+starts.length),
          source(rock),starts.length?starts.map(r=>box('rf-index-entry',el('strong',{},r.name),source(r))):fine('Žádný doložený nástup ve výběru.'))
      })
      if(!crags.length&&!matches(area))return []
      const c=data.counts.find(r=>r.area===area.osm_id)
      return card(title(area.name),fine('V rejstříku · skály '+c.crags+' · nástupy '+c.bottoms),source(area),crags)
    })
    status.textContent='Výběr · skály '+count+' · nástupy '+total
    entries.replaceChildren(...list)
  }
  q.oninput=draw
  draw()
  const view=box('rf-index noPrint',fine('Pouze místně · neúplné · kontrola '+day(data.checkedAt)),
    box('warning','Přístup a omezení neověřeny'),
    el('p',{},'Názvy skal a nástupů podle OpenStreetMap. Průběh cest, obtížnost, jištění, polohy a aktuální podmínky nejsou doložené. Bez navigace.'),
    fine(data.attribution+' · '+data.license),address(data.source),fine('Snímek OSM · '+data.snapshotAt),
    el('details',{},el('summary',{},'Licence a rozsah'),address(data.licenseUrl),
      fine('Výběr názvů a vazeb z mapové databáze. Každý záznam má vlastní odkaz, verzi a datum změny. Bez terénního ověření.')),
    label('Hledat v názvech',q),status,
    data.references.map(r=>card(el('strong',{},r.query),fine('Jen externí odkaz mimo rejstřík. Chybí podklady pro převzetí skal a cest.'),address(r.url))),
    entries,row(btn('Znovu ověřit',open)))
  active=view
  popup('Místní rejstřík skal',view)
  modal.addEventListener('close',()=>{
    view.replaceChildren()
    if(active===view)active=null
  },{once:true})
}
async function open(ev){
  const previous=revision
  if(!previous||!available())return clear()
  try{
    const data=await request('/names')
    if(!ev.target.isConnected)return
    if(!available()||revision!==previous||data.revision!==revision||
      !(Date.parse(data.until)>Date.now())||data.license!=='ODbL-1.0')throw Error()
    show(data)
  }catch{clear();toast('Místní rejstřík teď nelze ověřit.')}
}
window.addEventListener('offline',clear)
document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
