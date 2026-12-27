import {getBase, isWifi, locate, request} from './transport.mjs'

const blank = () => ({version:0,items:[],downloadedAt:null,changes:[],online:false,packs:{}})
let guide=blank(), active=false, paused=false, loaded=false, lastError=''
export const loadGuide=()=>guide
const settings=()=>JSON.parse(localStorage.getItem('rf.offline')||'null') ||
  {auto:false,radius:10,limit:500,wifi:true}
const writeSettings=s=>localStorage.setItem('rf.offline',JSON.stringify(s))
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length
const text=x=>typeof x==='string'&&x.trim().length>0
const source=x=>text(x)&&! /\bdemo\b|syntetick|synthetic/i.test(x)
const valid=x=>x?.demo===false && x.synthetic!==true && x.verified===true && source(x.source) &&
  Date.parse(x.checkedAt)<=Date.now() && x.rights?.online===true && /^[A-Za-z0-9_-]+$/.test(x.id)
const unexpired=x=>x.expiresAt==null||Date.now()<Date.parse(x.expiresAt)
const usable=p=>p?.verified===true&&p.synthetic!==true&&p.demo!==true&&p.rights?.online===true&&
  unexpired(p)&&text(p.id)&&text(p.author)&&text(p.license)&&text(p.alt)&&source(p.source)&&
  Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=2097152&&/^[a-f0-9]{64}$/.test(p.sha256)
const permittedPhoto=p=>usable(p)&&p.rights.offline===true
async function digest(text){
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return [...new Uint8Array(raw)].map(x=>x.toString(16).padStart(2,'0')).join('')
}
export async function verifyPhoto(p,src){
  return usable(p)&&typeof src==='string'&&src.length===p.bytes&&
    /^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(src)&&
    await digest(src)===p.sha256
}
const parents={sector:'area',rock:'sector',route:'rock'}

// Links are a complete replacement on every poll, including a zero-row delta.
// Validate the graph independently of the records. Never rewrite a foreign key.
function checkedLinks(items,links){
  if(links===undefined)return []
  const index=new Map(items.map(x=>[x.id,x]))
  const sources=new Set(),targets=new Set()
  const fail=()=>{throw Error('Nesouhlasí vazby duplicit.')}
  if(!Array.isArray(links))fail()
  for(const link of links){
    if(!link||Object.keys(link).length!==5)fail()
    const {source,target,sourceRevision,targetRevision,until}=link
    const a=index.get(source),b=index.get(target)
    if(!a||!b||a===b||a.parentId!==b.parentId||a.kind!==b.kind||
        a.revision!==sourceRevision||b.revision!==targetRevision||
        sources.has(source)||sources.has(target)||targets.has(source)||
        typeof until!=='string'||!Number.isFinite(Date.parse(until))||
        Date.parse(until)>Math.min(Date.parse(a.expiresAt),Date.parse(b.expiresAt)))fail()
    sources.add(source)
    targets.add(target)
  }
  return links.filter(link=>Date.now()<Date.parse(link.until))
}

function scopedLinks(items,links){
  if(!Array.isArray(links)||!links.length)return []
  const ids=new Set(items.map(x=>x.id))
  return links.filter(x=>ids.has(x.source)&&ids.has(x.target)&&Date.now()<Date.parse(x.until))
}

const descriptions={source:'Zdroj',approach:'Výchozí místo',name:'Název',access:'Přístup',restrictions:'Omezení',
  protection:'Jištění',length:'Délka',descent:'Sestup',description:'Popis',photos:'Snímky a topo',
  grade:'Stupeň',scale:'Stupnice',gradeOrder:'Řazení stupňů',lat:'Poloha',lon:'Poloha',visibility:'Přesnost polohy',
  parentId:'Zařazení',aliases:'Další názvy',rights:'Oprávnění',changedAt:'Datum změny',checkedAt:'Kontrola',expiresAt:'Platnost'}
function comparable(row,key){
  if(key!=='photos')return row[key]
  return (row.photos||[]).map(({src,...meta})=>meta)
}
export function merge(previous,delta){
  if(!Number.isSafeInteger(delta.version)||delta.version<previous.version||
      !Array.isArray(delta.items)||!Array.isArray(delta.deleted)) throw Error('Neplatná verze.')
  const map=new Map(previous.items.map(x=>[x.id,x]))
  const changes=[]
  const packs={...previous.packs}
  const ids=[...delta.deleted,...delta.items.map(x=>x.id)]
  if(new Set(ids).size!==ids.length)throw Error('Duplicitní položka.')
  for(const id of delta.deleted){
    if(map.has(id))changes.push('Staženo z katalogu · '+id)
    map.delete(id)
    delete packs[id]
  }
  for(const obj of delta.items){
    if(!valid(obj)||!obj.name||!Number.isInteger(obj.revision))throw Error('Nedoložená položka.')
    const old=map.get(obj.id)
    if(previous.version){
      const diff=old?[...new Set(Object.keys({...old,...obj}).filter(k=>k!=='revision'&&
        JSON.stringify(comparable(old,k))!==JSON.stringify(comparable(obj,k))).map(k=>descriptions[k]||'Další údaj'))]:[]
      changes.push((old?'Změna':'Přidáno')+' · '+obj.name+(diff.length?' ('+diff.join(', ')+')':''))
    }
    if(old&&(obj.revision<=old.revision||obj.kind!==old.kind))throw Error('Neplatná revize.')
    const photos=(obj.photos||[]).filter(usable).map(p=>{
      if('src' in p)throw Error('Neočekávaná příloha.')
      return {...p,lines:(p.lines||[]).filter(l=>l.verified===true&&l.synthetic!==true&&l.demo!==true)}
    })
    map.set(obj.id,{...obj,photos})
    delete packs[obj.id]
  }
  if(previous.version&&changes.length)changes.unshift('Vydání '+previous.version+' → '+delta.version)
  const items=[...map.values()]
  for(const r of items){
    if(r.kind==='area'? r.parentId!=null : !parents[r.kind]||map.get(r.parentId)?.kind!==parents[r.kind])
      throw Error('Neúplná verze katalogu.')
  }
  const merges=checkedLinks(items,delta.merges)
  return {version:delta.version,items,packs,online:true,...(merges.length?{merges}:{}),
    downloadedAt:previous.version===delta.version?previous.downloadedAt:new Date().toISOString(),
    changes:changes.length?changes:previous.changes||[]}
}

// Offline rights are inherited restrictively. A child cannot leak a withdrawn ancestor.
export function permitted(snapshot,staging=false){
  const keep=new Set(),live=new Map()
  const expired=snapshot.reviewAt!=null&&!(Date.now()<Date.parse(snapshot.reviewAt))
  for(const kind of ['area','sector','rock','route']){
    for(const x of snapshot.items){
      if(x.kind===kind&&valid(x)&&x.rights.offline===true&&
        (kind==='area'||keep.has(x.parentId))){
        keep.add(x.id)
        if(!expired&&unexpired(x)&&(kind==='area'||live.has(x.parentId)))live.set(x.id,x)
      }
    }
  }
  const packs=Object.fromEntries(Object.entries(snapshot.packs||{}).filter(([id])=>keep.has(id)))
  const items=snapshot.items.filter(x=>keep.has(x.id)).map(x=>{
    const row={...x}
    if(!live.has(x.id)){
      for(const field of ['lat','lon','access','approach','descent','protection','description','length','attributes'])delete row[field]
      delete packs[x.id]
      row.photos=[]
      row.restrictions=(x.restrictions||[]).map(r=>({...r,verified:false}))
      return row
    }
    row.photos=(x.photos||[]).filter(permittedPhoto).map(p=>{
      const copy={...p,lines:(p.lines||[]).filter(l=>live.get(l.routeId)?.parentId===x.id&&
        l.verified===true&&l.synthetic!==true&&l.demo!==true&&unexpired(l)&&
        (l.rights===undefined||l.rights.online===true&&l.rights.offline===true))}
      if(!staging&&!Object.hasOwn(packs,x.id))delete copy.src
      return copy
    })
    return row
  })
  const copy={...snapshot,online:false,items,packs,changes:[],expired:!!expired}
  delete copy.merges
  const allowed=scopedLinks([...live.values()],snapshot.integrity?.merges?.items)
  if(allowed.length)copy.merges=allowed
  return copy
}
export async function checkCache(snapshot){
  const copy=permitted(snapshot)
  if(copy.region&&!copy.expired)await verifyRegion(copy,copy.region,copy.region.integrity)
  for(const item of copy.items){
    if(!Object.hasOwn(copy.packs,item.id))continue
    for(const photo of item.photos){
      if(!await verifyPhoto(photo,photo.src)){
        for(const p of item.photos)delete p.src
        delete copy.packs[item.id]
        break
      }
    }
  }
  return copy
}
export async function restoreCache(snapshot){
  let copy
  try{copy=await checkCache(snapshot)}
  catch(error){
    if(!snapshot.region||!snapshot.integrity)throw error
    // A damaged regional mask must not silently expand the visible catalogue.
    copy=await checkCache({...snapshot,region:undefined,regionBlocked:true,queue:[],paused:true})
    if(copy.expired)throw error
  }
  if(copy.integrity&&!copy.expired)await verifyOffline(copy,copy.integrity)
  return copy
}
let disconnections=0
export function disconnect(){
  disconnections++
  guide=permitted(guide)
  return guide
}

export function nearby(items,here,radius){
  const rad=Math.PI/180
  return items.filter(x=>{
    if(x.kind!=='rock'||!['exact','approximate'].includes(x.visibility)||
       !Number.isFinite(x.lat)||!Number.isFinite(x.lon))return false
    const a=Math.sin((here.lat-x.lat)*rad/2)**2+
      Math.cos(here.lat*rad)*Math.cos(x.lat*rad)*Math.sin((here.lon-x.lon)*rad/2)**2
    return 12742*Math.asin(Math.sqrt(Math.min(1,a)))<=radius
  }).map(x=>x.id)
}
export const allowed=(s,wifi,size)=>(!s.wifi||wifi)&&size<=s.limit*1048576

// Commit the catalogue cursor and its permitted content in one IndexedDB transaction.
async function disk(value){
  const base=getBase()
  const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('rockfield-guide',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('copies')
    req.onerror=()=>fail(req.error)
    req.onsuccess=()=>ok(req.result)
  })
  try{
    return await new Promise((ok,fail)=>{
      const tx=db.transaction('copies',value===undefined?'readonly':'readwrite')
      const table=tx.objectStore('copies')
      const req=value===undefined?table.get(base):value===null?table.delete(base):table.put(permitted(value),base)
      tx.oncomplete=()=>ok(req.result)
      tx.onabort=()=>fail(tx.error)
    })
  }finally{db.close()}
}
export async function verifyOffline(snapshot,pkg){
  const {manifest:m}=pkg
  const expected=permitted(snapshot,true).items
  for(const item of expected)for(const p of item.photos)delete p.src
  const index=new Map(expected.map(x=>[x.id,x]))
  const fail=()=>{throw Error('Neshoda offline vydání. Kopie byla pozastavena.')}
  const sync=pkg.sync||{version:snapshot.version,items:pkg.order.map(([id,hasPhotos])=>{
    if(!index.has(id))fail()
    const row={...index.get(id)}
    if(!hasPhotos)delete row.photos
    return row
  }),deleted:[]}
  if(m?.schema!==1||m.use!=='offline'||sync.version!==snapshot.version||
      m.baseVersion!==0||sync.deleted.length||!Number.isFinite(Date.parse(m.generatedAt))||
      Date.parse(m.generatedAt)>Date.now()+60000||
      (m.reviewAt!==null&&!(Date.now()<Date.parse(m.reviewAt))))fail()
  const hash=value=>digest(JSON.stringify(value))
  if(pkg.merges!==undefined){
    const links=pkg.merges?.items
    if(!Array.isArray(links)||pkg.merges.hash!==await hash({targetHash:m.targetHash,items:links}))fail()
    const active=checkedLinks(expected,links)
    if(snapshot.online&&active.some(x=>!snapshot.merges?.some(y=>JSON.stringify(y)===JSON.stringify(x))))fail()
  }
  const sorted=[...sync.items].sort((a,b)=>a.id===b.id?0:a.id<b.id?-1:1)
  if(m.syncHash!==await hash(sync)||m.targetHash!==await hash({version:sync.version,items:sorted}))fail()
  if(expected.length!==sync.items.length)fail()
  if(new Set(sync.items.map(x=>x.id)).size!==sync.items.length)fail()
  for(const row of sync.items){
    const r={...index.get(row.id)}
    if(!('photos' in row)&&r.photos?.length===0)delete r.photos
    if(!r.rights?.offline||!unexpired(r)||!r.expiresAt||JSON.stringify(r)!==JSON.stringify(row))fail()
  }
}
// A regional edition is a verified view over the same offline records. Keep
// one copy of each file, with an independent manifest for the selected area.
function projectRegion(snapshot,region){
  const ids=new Set(),rows=permitted(snapshot).items
  for(const kind of ['area','sector','rock','route']){
    for(const row of rows)if(row.kind===kind&&
      (kind==='area'?region.areaIds.includes(row.id):ids.has(row.parentId)))ids.add(row.id)
  }
  return rows.filter(x=>ids.has(x.id)).map(x=>({...x,photos:!region.withMedia?[]:
    x.photos.map(p=>region.withTopo?p:{...p,lines:[]})}))
}
export function regionalView(snapshot){
  if(snapshot.regionBlocked)return {...snapshot,items:[],merges:[]}
  if(snapshot.online||!snapshot.region)return !snapshot.merges?snapshot:
    {...snapshot,merges:scopedLinks(snapshot.items,snapshot.merges)}
  const r=snapshot.region
  const items=snapshot.version===r.version&&Array.isArray(r.areaIds)?projectRegion(snapshot,r):[]
  return {...snapshot,items,merges:scopedLinks(items,snapshot.merges)}
}
export async function verifyRegion(snapshot,r,pkg){
  const fail=()=>{throw Error('Výběr nelze ověřit. Aktualizujte katalog a vyberte nové vydání.')}
  if(snapshot.withdrawn||!r||!pkg?.manifest||(!pkg.sync&&!Array.isArray(pkg.order))||!Array.isArray(r.areaIds)||
     !r.areaIds.length||r.version!==snapshot.version||pkg.manifest.targetHash!==r.hash||
     typeof r.withMedia!=='boolean'||typeof r.withTopo!=='boolean'||r.withTopo&&!r.withMedia||
     !/^[a-f0-9-]{36}$/.test(r.id)||!Number.isSafeInteger(r.count)||r.count<=0)fail()
  const items=projectRegion(snapshot,r)
  if(r.count!==items.length||new Set(r.areaIds).size!==r.areaIds.length||
     items.filter(x=>x.kind==='area').length!==r.areaIds.length)fail()
  await verifyOffline({...snapshot,items},pkg)
  return items
}
function clearRegion(target){
  if(!target.region)return
  const affected=new Set(target.region.owned||[])
  target.queue=(target.queue||[]).filter(([id])=>!affected.has(id))
  for(const id of affected)delete target.packs[id]
  for(const row of target.items)if(affected.has(row.id))for(const p of row.photos||[])delete p.src
  delete target.region
}
async function installRegion(descriptor){
  if(active||!guide.online||guide.withdrawn||guide.version!==descriptor.version||
      !/^[a-f0-9-]{36}$/.test(descriptor.id))throw Error('Nejdřív obnovte katalog.')
  const before=guide
  const pkg=await request('/packages/'+descriptor.id)
  const items=await verifyRegion(before,descriptor,pkg)
  if(guide!==before||active||!guide.online)throw Error('Katalog se změnil.')
  const next=structuredClone(guide)
  clearRegion(next)
  const selected=items.filter(x=>x.kind==='rock'&&x.photos.length&&!Object.hasOwn(next.packs,x.id))
  const {id,areaIds,version,hash,withMedia,withTopo,count}=descriptor
  const integrity={manifest:pkg.manifest,order:pkg.sync.items.map(x=>[x.id,Object.hasOwn(x,'photos')])}
  next.region={id,areaIds,version,hash,withMedia,withTopo,count,integrity,owned:selected.map(r=>r.id)}
  next.queue=selected.map(r=>[r.id,r.revision])
  next.paused=false
  await disk(next)
  if(guide!==before)throw Error('Katalog se změnil. Zopakujte výběr.')
  guide=next
  paused=false
  await transfer(selected.map(r=>r.id),false)
}
let refreshing
export function refreshGuide(){
  if(!refreshing)refreshing=refresh().finally(()=>{refreshing=null})
  return refreshing
}
async function refresh(){
  if(!getBase())return guide
  const generation=disconnections
  if(!loaded){
    try{
      const copy=await restoreCache(await disk()||blank())
      guide=copy;loaded=true;paused=copy.paused===true
    }catch{lastError='Nelze ověřit úložiště.'}
  }
  if(active)return guide
  let next,received=false
  try{
    const before=guide
    const since=before.online&&!before.withdrawn?before.version:0
    const delta=await request('/sync?since='+since+'&lite=1&compact=1')
    received=true
    next=merge(since&&!delta.withdrawn?before:blank(),delta)
    if(delta.hasLocalIndex===true)Object.defineProperty(next,'hasLocalIndex',{value:true})
    next.withdrawn=!!delta.withdrawn
    if(next.withdrawn)paused=true
    next.paused=paused
    next.queue=next.withdrawn?[]:pending({...next,queue:guide.queue}).map(x=>[x.id,x.revision])
    next.redraw=delta.items.length>0||delta.deleted.length>0
    if(delta.offline||globalThis.Rockfield||guide.integrity){
      await verifyOffline(next,delta.offline)
      next.reviewAt=delta.offline.manifest.reviewAt
      if(delta.offline.order)next.integrity=delta.offline
    }
    if(!since){
      // A full refresh after reconnect may reuse only unchanged permitted files.
      for(const row of next.items.filter(r=>r.kind==='rock')){
        const old=guide.items.find(r=>r.id===row.id)
        if(old?.revision!==row.revision||!Object.hasOwn(guide.packs,row.id))continue
        for(const p of row.photos.filter(permittedPhoto)){
          const cached=old.photos.find(x=>x.id===p.id)
          if(cached?.src&&await verifyPhoto(p,cached.src))p.src=cached.src
        }
        if(row.photos.filter(permittedPhoto).every(p=>p.src))next.packs[row.id]=guide.packs[row.id]
      }
    }
    if(guide.region&&!next.withdrawn){
      next.region=guide.region
      let eligible=false
      if(next.version===next.region.version){
        try{
          const listing=await request('/packages')
          eligible=listing.version===next.version&&listing.packages.some(r=>
            r.id===next.region.id&&r.hash===next.region.hash&&r.version===next.version)
        }catch{ /* A stale regional selection must not start new downloads. */ }
      }
      if(!eligible&&generation===disconnections)clearRegion(next)
      if(!guide.region)clearRegion(next)
    }
    if(generation!==disconnections){
      // Apply verified withdrawals but never restore online-only fields after a disconnect.
      if(!next.withdrawn&&next.version===guide.version){
        // A link may be withdrawn without a catalogue change. Preserve the
        // disconnected copy and its regional scope, discard superseded links.
        if(!guide.integrity?.merges||guide.integrity.merges.hash===next.integrity?.merges?.hash)return guide
        next={...guide,integrity:{...guide.integrity}}
        delete next.integrity.merges
        delete next.merges
      }else{
        if(next.region)clearRegion(next)
        next=permitted(next)
      }
    }
  }catch(e){
    if(received){
      guide=blank()
      await disk(null).catch(()=>{})
    }
    lastError=e.message
    return disconnect()
  }
  guide=next
  try{await disk(next);lastError=''}catch{
    lastError='Kopii se nepodařilo uložit. Zkontrolujte volné místo.'
    await disk(null).catch(()=>{})
  }
  return guide
}

export async function openPhotos(id){
  const item=guide.items.find(x=>x.kind==='rock'&&x.id===id)
  if(!item||!guide.online||!unexpired(item))throw Error('Podklad není dostupný.')
  const fresh=await request('/items/'+encodeURIComponent(id))
  if(!valid(fresh)||fresh.id!==id||fresh.revision!==item.revision||!guide.online||
     !guide.items.includes(item))throw Error('Změna vydání. Aktualizujte katalog.')
  const accepted=[]
  for(const p of item.photos.filter(usable)){
    const file=fresh.photos?.find(x=>x.id===p.id)
    if(!file||file.verified!==true||file.rights?.online!==true||
       file.rights.offline!==p.rights.offline||file.sha256!=null&&file.sha256!==p.sha256||
       !await verifyPhoto(p,file.src))throw Error('Přílohu nelze ověřit.')
    accepted.push([p,file.src])
  }
  if(!unexpired(item)||!guide.online||!guide.items.includes(item)||
     guide.reviewAt&&!(Date.now()<Date.parse(guide.reviewAt)))throw Error('Platnost vydání skončila.')
  for(const [p,src] of accepted)p.src=src
  return item
}
function packageSize(rock){
  return bytes(rock)+rock.photos.reduce((n,p)=>n+(p.src?0:p.bytes||0),0)
}
const stored=snap=>Object.values(snap.packs).reduce((n,p)=>n+p.size,0)
function pending(snapshot){
  const wanted=new Map(snapshot.queue||[])
  return permitted(snapshot).items.filter(x=>x.kind==='rock'&&unexpired(x)&&
    wanted.get(x.id)===x.revision&&!Object.hasOwn(snapshot.packs,x.id))
}
async function queue(selection){
  if(active)return
  guide.queue=selection.map(x=>[x.id,x.revision])
  guide.paused=paused=false
  await disk(guide)
}
async function transfer(ids,automatic,progress=()=>{}){
  if(active)return false
  active=true
  try{
    for(const id of ids){
      const opts=settings()
      if(paused||!guide.online||document.hidden||(automatic&&!opts.auto))return false
      const row=permitted(guide).items.find(x=>x.kind==='rock'&&x.id===id)
      if(!row||!unexpired(row)||Object.hasOwn(guide.packs,id))continue
      const size=packageSize(row)
      if(!allowed(opts,isWifi(),stored(guide)+size)){
        lastError=opts.wifi&&!isWifi()?'Čekám na ověřenou Wi-Fi.':'Překročen limit balíčků.'
        return false
      }
      progress(row.name)
      const live=guide.items.find(x=>x.id===id)
      if(row.photos.some(p=>!p.src))await openPhotos(id)
      if(paused||!guide.online||document.hidden||(automatic&&!settings().auto)||!guide.items.includes(live))return false
      const updated=permitted(guide,true).items.find(x=>x.id===id)
      if(!updated||updated.photos.some(p=>!p.src))throw Error('Neúplný balíček.')
      if(!allowed(settings(),isWifi(),stored(guide)+bytes(updated)))return false
      const packs={...guide.packs,[id]:{size:bytes(updated),at:new Date().toISOString()}}
      const queue=(guide.queue||[]).filter(([queued])=>queued!==id)
      await disk({...guide,packs,queue})
      if(!guide.items.includes(live))return false
      guide.packs=packs
      guide.queue=queue
    }
    lastError=''
    return true
  }catch(e){lastError=e.message;return false}
  finally{active=false}
}
export async function autoDownload(snapshot){
  const s=settings()
  if(paused||!snapshot.online||active||!allowed(s,isWifi(),stored(snapshot)))return false
  const wanted=pending(snapshot)
  if(wanted.length&&!await transfer(wanted.map(x=>x.id),false))return false
  if(!s.auto||!snapshot.items.some(x=>x.kind==='rock')||document.hidden)return false
  try{
    const here=await locate()
    if(!guide.online||guide.version!==snapshot.version||!settings().auto)return false
    return transfer(nearby(permitted(snapshot).items,here,settings().radius),true)
  }catch{lastError='Poloha není dostupná. Použijte ruční výběr.';return false}
}

export function offlineView(container,snapshot,selectedIds,onChange){
  const node=(type,...children)=>{
    const el=document.createElement(type)
    el.append(...children)
    return el
  }
  const card=(...children)=>{const el=node('section',...children);el.className='card';return el}
  const choice=(text,key,choices)=>{
    const el=node('select')
    for(const n of choices)el.add(new Option(String(n),String(n),false,opts[key]===n))
    el.onchange=()=>{opts[key]=Number(el.value);writeSettings(opts)}
    return node('label',text,el)
  }
  const button=(label,action)=>{
    const b=node('button',label)
    b.onclick=async()=>{
      b.disabled=true
      try{await action()}catch(e){status.textContent=e.message}finally{b.disabled=false}
    }
    return b
  }
  const opts=settings()
  const check=(label,key)=>{
    const input=node('input')
    input.type='checkbox'
    input.checked=opts[key]
    input.onchange=async()=>{
      opts[key]=input.checked
      writeSettings(opts)
      if((key==='auto'&&opts.auto)||(key==='wifi'&&!opts.wifi)){
        await autoDownload(snapshot)
        onChange()
      }
    }
    return node('label',input,label)
  }
  const local=permitted(snapshot)
  const regional=card(node('h3','Vydání podle oblastí'))
  if(snapshot.regionBlocked)regional.append(
    node('p','Vybranou oblast nelze ověřit. Společná kopie prošla samostatnou kontrolou.'),
    button('Vrátit se ke společné kopii',async()=>{
      const current=guide
      if(!current.regionBlocked||!current.integrity)throw Error('Aktualizujte katalog.')
      await verifyOffline(current,current.integrity)
      if(guide!==current)throw Error('Katalog se změnil.')
      delete current.regionBlocked
      await disk(current)
      onChange()
    }))
  if(snapshot.region){
    const r=snapshot.region
    const names=local.items.filter(x=>x.kind==='area'&&r.areaIds.includes(x.id)).map(x=>x.name)
    regional.append(node('p',names.join(' · ')+' · v'+r.version+' · '+r.count+' položek'),
      node('small',r.withTopo?'Text, snímky a topo':r.withMedia?'Text a snímky':'Pouze text'),
      button('Odebrat výběr oblastí',async()=>{
        if(active)throw Error('Pozastavte přenos a vyčkejte.')
        clearRegion(guide)
        await disk(guide)
        onChange()
      }))
  }
  if(snapshot.online&&!snapshot.withdrawn){
    const available=node('div')
    regional.append(button('Najít vydání oblastí',async()=>{
      const listing=await request('/packages')
      if(guide.version!==listing.version||!guide.online)throw Error('Aktualizujte katalog.')
      available.replaceChildren(...listing.packages.map(r=>card(
        node('p',r.name+' · '+r.count+' položek'),
        node('small',(r.withTopo?'Text, snímky a topo':r.withMedia?'Text a snímky':'Pouze text')+
          ' · '+Math.ceil((r.bytes+r.mediaBytes)/1024)+' kB'),
        button('Použít pro offline',async()=>{await installRegion(r);onChange()}))))
      if(!listing.packages.length)available.append(node('p','Pro aktuální verzi nejsou vydané oblasti.'))
    }),available)
  }
  regional.append(node('small','Výběr omezuje zobrazení bez sítě. Nahradí předchozí oblast, její nové přílohy a čekající frontu. Společný text a vlastní stažené soubory zůstávají oddělené.'))
  const rocks=local.items.filter(x=>x.kind==='rock')
  const ids=new Set(local.items.filter(x=>x.kind==='route'&&selectedIds.includes(x.id)).map(x=>x.parentId))
  const selection=rocks.filter(x=>ids.has(x.id)||selectedIds.includes(x.id))
  const size=selection.reduce((n,x)=>n+(Object.hasOwn(local.packs,x.id)?0:packageSize(x)),0)
  const status=node('p',snapshot.withdrawn?'Vydání pozastaveno · omezení neověřena':lastError || (snapshot.online?'Připojeno':local.expired?
    'Termín kontroly uplynul · omezení neověřena':'Bez spojení · omezení neověřena'))
  status.setAttribute('role','status')
  const mb=n=>(n/1048576).toLocaleString('cs',{maximumFractionDigits:3})+' MB'
  const test=button('Vyzkoušet bez sítě',async()=>{
    const copy=regionalView(await restoreCache(await disk()||blank()))
    if(copy.regionBlocked)throw Error('Vybranou oblast nelze ověřit.')
    const missing=[]
    for(const item of copy.items.filter(x=>x.kind==='rock')){
      if(!item.photos.length&&(!copy.region||copy.region.withMedia))missing.push(item.name+' · bez fotografie')
      for(const p of item.photos){
        if(!p.src){missing.push(item.name+' · chybí snímek');continue}
        const image=new Image()
        image.src=p.src
        try{await image.decode()}catch{missing.push(item.name+' · nečitelný snímek')}
      }
    }
    status.textContent='Místní kontrola · '+copy.items.length+' položek. Omezení neověřena. '+missing.join(' / ')
  })
  const manual=button('Stáhnout výběr',async()=>{
    await queue(selection)
    await transfer(selection.map(r=>r.id),false,name=>status.textContent='Ukládám · '+name)
    onChange()
  })
  manual.disabled=!selection.length||!snapshot.online
  const secret='rf.returnPoint'
  const saved=JSON.parse(localStorage.getItem(secret)||'null')
  const point=card(node('h3','Soukromý bod návratu'),
    node('p',saved?[saved.lat.toFixed(5),saved.lon.toFixed(5)].join(' / '):'Bez bodu. Ukládá se pouze v tomto zařízení.'),
    button('Připnout mou polohu',async()=>{
      localStorage.setItem(secret,JSON.stringify(await locate()))
      onChange()
    }))
  if(saved)point.append(button('Smazat bod',()=>{localStorage.removeItem(secret);onChange()}))
  container.replaceChildren(status,card(node('h3','V telefonu'),
    node('p','Verze '+snapshot.version+' · '+local.items.length+' povolených položek'),
    node('small',snapshot.downloadedAt?'Staženo '+new Date(snapshot.downloadedAt).toLocaleString('cs'):'Katalog dosud nebyl stažen.'),
      node('p','Balíčky '+mb(stored(local))+' z '+opts.limit+' MB'),
      node('small',paused?'Stahování je pozastavené. Pro další přenos stiskněte Pokračovat.':''),test,
    button('Aktualizovat',async()=>{await autoDownload(await refreshGuide());onChange()})),
    regional,card(node('h3','Výběr ze seznamu'),node('p',selection.length+' skal · navíc '+mb(size)),
      node('small','Text se obnovuje s katalogem. Balíčky zahrnují dostupné snímky a ověřené linie. Mapové dlaždice se do balíčků neukládají. Nový výběr nahradí čekající frontu.'),
      ...selection.map(r=>node('small',r.name+' · '+r.photos.length+' snímků · '+r.photos.flatMap(p=>p.lines||[]).length+' linií')),
      node('small','Čeká na stažení · '+pending(local).length),
      manual,button(paused?'Pokračovat':'Pozastavit',async()=>{
        guide.paused=paused=!paused
        await disk(guide)
        if(!paused)await autoDownload(guide)
        onChange()
      }),button('Zrušit čekající výběr',async()=>{
        guide.queue=[]
        guide.paused=paused=true
        await disk(guide)
        onChange()
      })),
    card(node('h3','Automatické stahování'),
      node('small','Při otevření a během používání. Poloha pro výběr okolí zůstane v zařízení a neukládá se. Volba sítě i limit platí pro balíčky. Katalog se aktualizuje nezávisle.'),
      choice('Okruh v km','radius',[1,5,10,20,50,100]),choice('Limit v MB','limit',[5,50,100,500,1000]),
      check('Jen přes Wi-Fi','wifi'),check('Skály v okolí','auto'),
      node('small',isWifi()?'Připojeno k Wi-Fi':'Wi-Fi nelze potvrdit. Při omezení na Wi-Fi se balíčky nestahují.')),
    ...rocks.filter(x=>Object.hasOwn(local.packs,x.id)).map(r=>card(node('h3',r.name),
      node('small',mb(local.packs[r.id].size)+' · '+new Date(local.packs[r.id].at).toLocaleString('cs')),
      button('Odebrat stažené přílohy',async()=>{
        const row=guide.items.find(x=>x.id===r.id)
        for(const p of row.photos)delete p.src
        delete guide.packs[r.id]
        await disk(guide)
        onChange()
      }))),point)
}
