import {getBase, isWifi, locate, request} from './transport.mjs'

const blank = () => ({version:0,items:[],downloadedAt:null,changes:[],online:false,packs:{}})
let guide=blank(), active=false, paused=false, loaded=false, lastError=''
export const loadGuide=()=>guide
const settings=()=>JSON.parse(localStorage.getItem('rf.offline')||'null') ||
  {auto:false,radius:10,limit:500,wifi:true}
const writeSettings=s=>localStorage.setItem('rf.offline',JSON.stringify(s))
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length
const valid=x=>x?.demo===false && x.verified===true && x.source?.trim() &&
  Date.parse(x.checkedAt)<=Date.now() && x.rights?.online && /^[A-Za-z0-9_-]+$/.test(x.id)
const usable=p=>p.verified===true && p.author && p.license && p.rights?.online
const permittedPhoto=p=>usable(p)&&p.rights.offline
const unexpired=x=>!x.expiresAt||Date.now()<Date.parse(x.expiresAt)
const parents={sector:'area',rock:'sector',route:'rock'}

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
    const photos=(obj.photos||[]).filter(usable).map(p=>({...p,lines:(p.lines||[]).filter(l=>l.verified===true)}))
    map.set(obj.id,{...obj,photos})
    delete packs[obj.id]
  }
  if(previous.version&&changes.length)changes.unshift('Vydání '+previous.version+' → '+delta.version)
  const items=[...map.values()]
  for(const r of items){
    if(r.kind==='area'? r.parentId!=null : !parents[r.kind]||map.get(r.parentId)?.kind!==parents[r.kind])
      throw Error('Neúplná verze katalogu.')
  }
  return {version:delta.version,items,packs,online:true,
    downloadedAt:previous.version===delta.version?previous.downloadedAt:new Date().toISOString(),
    changes:changes.length?changes:previous.changes||[]}
}

// Offline rights are inherited restrictively. A child cannot leak a withdrawn ancestor.
export function permitted(snapshot,staging=false){
  const keep=new Set()
  for(const kind of ['area','sector','rock','route']){
    for(const x of snapshot.items){
      if(x.kind===kind&&valid(x)&&x.rights.offline&&
        (kind==='area'||keep.has(x.parentId)))keep.add(x.id)
    }
  }
  const packs=Object.fromEntries(Object.entries(snapshot.packs||{}).filter(([id])=>keep.has(id)))
  const liveRoutes=new Set(snapshot.items.filter(x=>x.kind==='route'&&keep.has(x.id)&&unexpired(x)).map(x=>x.id))
  const items=snapshot.items.filter(x=>keep.has(x.id)).map(x=>{
    const row={...x}
    if(!unexpired(x)){
      for(const field of ['lat','lon','access','approach','descent','protection','description'])delete row[field]
      delete packs[x.id]
      row.photos=[]
      row.restrictions=(x.restrictions||[]).map(r=>({...r,verified:false}))
      return row
    }
    row.photos=(x.photos||[]).filter(permittedPhoto).map(p=>{
      const copy={...p,lines:(p.lines||[]).filter(l=>liveRoutes.has(l.routeId)&&l.verified)}
      if(!staging&&!Object.hasOwn(packs,x.id))delete copy.src
      return copy
    })
    return row
  })
  const expired=snapshot.reviewAt && Date.parse(snapshot.reviewAt)<=Date.now()
  return {...snapshot,online:false,items,packs,changes:[],expired:!!expired}
}
export function disconnect(){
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
  const index=new Map(snapshot.items.map(x=>[x.id,x]))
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
  const hash=async value=>{
    const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))
    return [...new Uint8Array(raw)].map(x=>x.toString(16).padStart(2,'0')).join('')
  }
  const sorted=[...sync.items].sort((a,b)=>a.id===b.id?0:a.id<b.id?-1:1)
  if(m.syncHash!==await hash(sync)||m.targetHash!==await hash({version:sync.version,items:sorted}))fail()
  const expected=permitted(snapshot).items
  if(expected.length!==sync.items.length||snapshot.items.some(x=>x.photos?.length))fail()
  if(new Set(sync.items.map(x=>x.id)).size!==sync.items.length)fail()
  for(const row of sync.items){
    const r={...index.get(row.id)}
    if(!('photos' in row)&&r.photos?.length===0)delete r.photos
    if(!r.rights?.offline||!unexpired(r)||!r.expiresAt||JSON.stringify(r)!==JSON.stringify(row))fail()
  }
}
let refreshing
export function refreshGuide(){
  if(!refreshing)refreshing=refresh().finally(()=>{refreshing=null})
  return refreshing
}
async function refresh(){
  if(!getBase())return guide
  if(!loaded){
    try{guide=permitted(await disk()||blank());loaded=true}catch{lastError='Nelze načíst úložiště.'}
  }
  if(active)return guide
  let next
  try{
    const since=guide.online&&!guide.withdrawn?guide.version:0
    const delta=await request('/sync?since='+since+'&lite=1&compact=1')
    next=merge(since&&!delta.withdrawn?guide:blank(),delta)
    next.withdrawn=!!delta.withdrawn
    next.redraw=delta.items.length>0||delta.deleted.length>0
    if(delta.offline||globalThis.Rockfield){
      try{
        await verifyOffline(next,delta.offline)
        next.reviewAt=delta.offline.manifest.reviewAt
      }catch(e){
        guide=blank()
        await disk(null)
        throw e
      }
    }
    if(!since){
      // A full refresh after reconnect may reuse only unchanged permitted files.
      for(const row of next.items.filter(r=>r.kind==='rock')){
        const old=guide.items.find(r=>r.id===row.id)
        if(old?.revision!==row.revision||!Object.hasOwn(guide.packs,row.id))continue
        for(const p of row.photos.filter(permittedPhoto)){
          const cached=old.photos.find(x=>x.id===p.id)
          if(cached?.src)p.src=cached.src
        }
        next.packs[row.id]=guide.packs[row.id]
      }
    }
  }catch(e){lastError=e.message; return disconnect()}
  guide=next
  try{await disk(next);lastError=''}catch{
    lastError='Kopii se nepodařilo uložit. Zkontrolujte volné místo.'
    await disk(null).catch(()=>{})
  }
  return guide
}

export async function openPhotos(id){
  const item=guide.items.find(x=>x.kind==='rock'&&x.id===id)
  if(globalThis.Rockfield||!item||!guide.online||!unexpired(item))throw Error('Podklad není dostupný.')
  const fresh=await request('/items/'+encodeURIComponent(id))
  if(!valid(fresh)||fresh.id!==id||fresh.revision!==item.revision||!guide.online||
     !guide.items.includes(item))throw Error('Změna vydání. Aktualizujte katalog.')
  for(const p of item.photos.filter(usable)){
    const file=fresh.photos?.find(x=>x.id===p.id&&usable(x))
    if(file&&/^data:image\/(png|jpeg);base64,/.test(file.src))p.src=file.src
  }
  return item
}
function packageSize(rock){
  return bytes(rock)+rock.photos.reduce((n,p)=>n+(p.src?0:p.bytes||0),0)
}
const stored=snap=>Object.values(snap.packs).reduce((n,p)=>n+p.size,0)
async function transfer(ids,automatic,progress=()=>{}){
  if(active)return false
  active=true
  try{
    for(const id of ids){
      const opts=settings()
      if(paused||(automatic&&!opts.auto))return false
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
      if(paused||(automatic&&!settings().auto)||!guide.items.includes(live))return false
      const updated=permitted(guide,true).items.find(x=>x.id===id)
      if(!updated||updated.photos.some(p=>!p.src))throw Error('Neúplný balíček.')
      if(!allowed(settings(),isWifi(),stored(guide)+bytes(updated)))return false
      const packs={...guide.packs,[id]:{size:bytes(updated),at:new Date().toISOString()}}
      await disk({...guide,packs})
      guide.packs=packs
    }
    lastError=''
    return true
  }catch(e){lastError=e.message;return false}
  finally{active=false}
}
export async function autoDownload(snapshot){
  const s=settings()
  if(!s.auto||paused||!snapshot.online||active||!allowed(s,isWifi(),stored(snapshot)))return false
  try{
    const here=await locate()
    return transfer(nearby(snapshot.items,here,s.radius),true)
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
      if(key==='auto'&&opts.auto){
        paused=false
        await autoDownload(snapshot)
        onChange()
      }
    }
    return node('label',input,label)
  }
  const local=permitted(snapshot)
  const rocks=local.items.filter(x=>x.kind==='rock')
  const ids=new Set(local.items.filter(x=>x.kind==='route'&&selectedIds.includes(x.id)).map(x=>x.parentId))
  const selection=rocks.filter(x=>ids.has(x.id)||selectedIds.includes(x.id))
  const size=selection.reduce((n,x)=>n+(Object.hasOwn(local.packs,x.id)?0:packageSize(x)),0)
  const status=node('p',lastError || (snapshot.online?'Připojeno':local.expired?
    'Termín kontroly uplynul · omezení neověřena':'Bez spojení · omezení neověřena'))
  status.setAttribute('role','status')
  const mb=n=>(n/1048576).toLocaleString('cs',{maximumFractionDigits:3})+' MB'
  const test=button('Vyzkoušet bez sítě',async()=>{
    const copy=permitted(await disk()||blank())
    const missing=[]
    for(const item of copy.items.filter(x=>x.kind==='rock')){
      if(!item.photos.length)missing.push(item.name+' · bez fotografie')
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
    paused=false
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
    node('p','Balíčky '+mb(stored(local))+' z '+opts.limit+' MB'),test,
    button('Aktualizovat',async()=>{await refreshGuide();onChange()})),
    card(node('h3','Výběr ze seznamu'),node('p',selection.length+' skal · navíc '+mb(size)),
      node('small','Text se obnovuje s katalogem. Balíčky zahrnují dostupné snímky a ověřené linie. Mapové dlaždice nejsou k dispozici.'),
      ...selection.map(r=>node('small',r.name+' · '+r.photos.length+' snímků · '+r.photos.flatMap(p=>p.lines||[]).length+' linií')),
      manual,button(paused?'Pokračovat':'Pozastavit',async()=>{
        paused=!paused
        if(!paused)await transfer(selection.map(r=>r.id),false)
        onChange()
      })),
    card(node('h3','Automatické stahování'),
      node('small','Při otevření a během používání. Poloha pro výběr okolí zůstane v zařízení a neukládá se.'),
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
