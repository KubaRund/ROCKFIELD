import {readFileSync,statSync} from 'node:fs'
import {check,text} from './db.mjs'
import {records,visible,guide,version,validate,recordChanges} from './catalog.mjs'
import {checkRelease,digest} from '../data-quality/catalog.mjs'
import {buildPackage,applyPackage} from '../data-quality/sync.mjs'
import {reviewedMedia,attachMedia} from './media.mjs'
import {regionHistory} from './regions.mjs'
import {syncMerges} from './merges.mjs'

// The registry is provisioned out of band. No HTTP handler can create a grant.
function readGrants(path){
  if(!path)return []
  if(statSync(path).size>8*1024*1024)throw Error('registry size')
  const rows=JSON.parse(readFileSync(path,'utf8'))
  // Concurrent live and pending revisions are allowed, never duplicate approvals.
  if(!Array.isArray(rows)||new Set(rows.map(g=>g.id+':'+g.sha256)).size!==rows.length)throw Error('invalid registry')
  return rows
}
export function capabilities(who,registry,restricted){
  const owner=who.role==='owner'
  let grants=[]
  try{grants=readGrants(registry).filter(g=>g.approved===true&&g.authentic===true&&
    Date.parse(g.from)<=Date.now()&&Date.now()<Date.parse(g.until))}catch{}
  return {
    import:owner&&(!restricted||grants.some(g=>!!g.intakeSha256)),
    export:owner&&(!restricted||grants.some(g=>g.rights?.export===true)),
    media:['owner','editor','reviewer'].includes(who.role)&&(!restricted||grants.some(g=>Array.isArray(g.media))),
    packages:owner&&restricted
  }
}
export function candidate(item,map){
  const {photos,...plain}=item
  const copy=visible(plain,map)
  if(copy.rights.export===false)delete copy.rights.export
  for(const key of ['surface','inclination','width','terrain','routeType','order']){
    if(copy[key]==null)delete copy[key]
  }
  return copy
}
function snapshot(db,registry,at,incoming=[],author=null){
  const map=records(db)
  const grants=new Map(readGrants(registry).map(g=>[g.id+':'+g.sha256,g]))
  const proposals=new Map()
  for(const entry of incoming){
    validate(entry,map,false)
    if(proposals.has(entry.id))throw Error('duplicate proposal')
    proposals.set(entry.id,entry)
  }
  for(const entry of incoming)map.set(entry.id,{data:{...entry,revision:entry.revision+1},archived:false})
  const items=[...map.values()].filter(r=>!r.archived).map(r=>candidate(r.data,map))
  const byId=new Map()
  const approvalsById=new Map()
  const files=new Map()
  const reviews=new Map()
  for(const entry of db.all('SELECT data FROM drafts ORDER BY rowid')){
    const d=JSON.parse(entry.data)
    if(d.status==='published')reviews.set(d.item.id,d)
  }
  for(const row of items){
    const approval=grants.get(row.id+':'+digest(row))
    approvalsById.set(row.id,approval)
    const {intakeSha256,media=[],...grant}=approval
    const proposal=proposals.get(row.id)
    if(proposal&&intakeSha256!==digest(proposal))throw Error('intake mismatch')
    const d=proposal?{author,item:proposal,reviewer:grant.reviewer}:reviews.get(row.id)
    if(!grant||!d||d.item.revision+1!==row.revision||grant.reviewer!==d.reviewer||
      d.author===grant.reviewer||grant.evidence!==map.get(row.id).data.proof||
      Date.parse(grant.until)<Date.parse(row.expiresAt))throw Error('insufficient coverage')
    const raw=map.get(row.id).data
    if(raw.photos?.length&&intakeSha256!==digest({...raw,revision:row.revision-1}))
      throw Error('unapproved media intake')
    if(raw.photos?.length||media.length)
      files.set(row.id,reviewedMedia(row,raw,map,grant,media,at,!!proposal))
    byId.set(row.id,grant)
  }
  const approvals=[...byId.values()]
  checkRelease(items,approvals,{at,use:'online'})
  return {items,byId,files,approvalsById}
}
export function authorizeMedia(db,who,item,registry){
  if(!item?.photos?.length)return
  check(['owner','editor','reviewer'].includes(who.role),403)
  try{
    snapshot(db,registry,new Date().toISOString(),[item],who.username)
  }catch{check(false,403,'Příloha vyžaduje samostatné doložení fotografie, linií, soukromí a oprávnění.')}
}
export function redactMedia(db,state,registry){
  // Never replay copies from archived or superseded revisions. An unpublished
  // candidate can be inspected only while its exact grant remains current.
  const at=new Date().toISOString()
  let allowed
  try{allowed=snapshot(db,registry,at).files}catch{allowed=new Map()}
  for(const item of state.items)if(!allowed.has(item.id))delete item.photos
  for(const item of state.archived)delete item.photos
  const live=new Map(state.items.map(x=>[x.id,x]))
  for(const d of state.drafts){
    if(d.before){
      delete d.before.photos
      const current=live.get(d.before.id)
      if(current?.revision===d.before.revision&&current.photos)d.before.photos=current.photos
    }
    if(!d.item.photos?.length)continue
    if(d.status==='published'){delete d.item.photos;continue}
    try{snapshot(db,registry,at,[d.item],d.author)}catch{delete d.item.photos}
  }
}
export function authorizeTransfer(db,who,path,b,registry){
  check(who.role==='owner',403)
  if(path==='/import')check(Buffer.byteLength(JSON.stringify(b))<=1048576,413)
  try{
    if(path==='/import'){
      if(!Array.isArray(b.items)||!b.items.length||b.items.length>100||
          b.items.some(x=>x.photos?.length))throw Error('no intake')
      const current=records(db)
      for(const row of b.items){
        const before=current.get(row.id)
        if(before&&(before.archived||before.data.photos?.length||before.data.parentId!==row.parentId))
          throw Error('import scope')
      }
      snapshot(db,registry,new Date().toISOString(),b.items,who.username)
    }else{
      if(control(db).paused)throw Error('distribution paused')
      const {items}=snapshot(db,registry,new Date().toISOString())
      if(!items.some(x=>x.rights.export===true))throw Error('no export')
    }
  }catch{check(false,403,'Přenos vyžaduje samostatné schválení každého vstupu a výstupu v registru.')}
}
// Called inside the same transaction as the proposed write and its audit.
export function authorizePublication(db,id,registry){
  const draft=JSON.parse(db.one('SELECT data FROM drafts WHERE id=?',id).data)
  try{
    const {byId}=snapshot(db,registry,new Date().toISOString())
    const grant=byId.get(draft.item.id)
    if(grant.reviewer!==draft.reviewer||grant.reviewer===draft.author)throw Error('review')
  }catch{
    check(false,422,'Vydání zastaveno. Prověřte externí schválení, citaci, oprávnění a platnost celé sady.')
  }
}
export function offlinePackage(v,items,byId,at,files=new Map(),withTopo=true){
  const ids=new Set()
  for(const kind of ['area','sector','rock','route']){
    for(const row of items)if(row.kind===kind&&row.rights.offline&&
      (!row.parentId||ids.has(row.parentId)))ids.add(row.id)
  }
  const offline=items.filter(x=>ids.has(x.id))
  const grants=offline.map(x=>byId.get(x.id))
  const base={version:0,items:[]}
  const options={at,use:'offline'}
  const pkg=buildPackage(base,{version:v,items:offline},grants,options)
  applyPackage(base,pkg,grants,options)
  if(files.size){
    // D05 protects the text layer. Only independently checked metadata can
    // extend it. Include the exact result in both mobile integrity checks.
    pkg.sync.items=pkg.sync.items.map(x=>attachMedia(x,files.get(x.id),true,ids))
    if(!withTopo)for(const row of pkg.sync.items)for(const photo of row.photos||[])photo.lines=[]
    const sorted=pkg.sync.items.toSorted((a,b)=>a.id===b.id?0:a.id<b.id?-1:1)
    pkg.manifest.syncHash=digest(pkg.sync)
    pkg.manifest.targetHash=digest({version:v,items:sorted})
  }
  return pkg
}
const control=db=>db.one('SELECT paused,revoked FROM distribution WHERE singleton=1')

export function currentRelease(db,registry,at){
  if(control(db).paused)return null
  try{return snapshot(db,registry,at)}catch{return null}
}

export function managePackages(db,who,method,b,registry){
  check(who.role==='owner',403)
  const at=new Date().toISOString()
  const v=version(db)
  const paused=!!control(db).paused
  let pkg,current
  try{
    current=snapshot(db,registry,at)
    const {items,byId,files}=current
    pkg=offlinePackage(v,items,byId,at,files)
  }catch{ /* Always allow emergency suspension, even with broken grants. */ }
  if(method==='GET'){
    const rows=pkg?.sync.items||[]
    const mediaBytes=rows.reduce((n,r)=>n+(r.photos||[]).reduce((s,p)=>s+p.bytes,0),0)
    return {version:v,paused,withdrawn:paused||!pkg,count:rows.length,mediaBytes,
      regions:regionHistory(db,v,paused||!pkg?null:current,at),
      bytes:pkg?Buffer.byteLength(JSON.stringify(pkg)):0,
      reviewAt:pkg?.manifest.reviewAt??null,hash:pkg?.manifest.targetHash??null,
      history:db.all('SELECT version,id FROM changes ORDER BY version DESC,id LIMIT 200')}
  }
  check(method==='POST',404)
  check(text(b.reason,500)&&['pause','resume','verify'].includes(b.action))
  check(b.version===v,409)
  if(b.action!=='pause')check(pkg,422,'Nejprve obnovte nezávislé schválení aktuálního obsahu.')
  if(b.action!=='verify'){
    const next=b.action==='pause'
    check(next!==paused,409)
    db.run('UPDATE distribution SET paused=? WHERE singleton=1',Number(next))
    // Suspension changes the release cursor, not the content revisions.
    // Only clients which actually saw a suspended version need a full set.
    recordChanges(db,[])
    if(next)db.run('INSERT INTO package_holds(start) VALUES(?)',version(db))
    else db.run('UPDATE package_holds SET end=? WHERE end IS NULL',version(db))
  }
  db.audit(who.username,'package:'+b.action,'v'+v,
    [b.reason,pkg?.manifest.targetHash].filter(Boolean).join(' · '))
  return {ok:true}
}

export function distribution(db,path,query,registry){
  const at=new Date().toISOString()
  const v=version(db)
  const direct=path.startsWith('/items/')
  let current
  const {paused,revoked}=control(db)
  if(!paused){
    try{current=snapshot(db,registry,at)}catch{ /* fail closed */ }
    if(!direct&&!!revoked!==!current){
      db.run('UPDATE distribution SET revoked=? WHERE singleton=1',Number(!current))
      db.audit('system',current?'package:valid':'package:withdrawn','v'+v)
    }
  }
  if(!current){
    // Do not leak or prolong a previous release when the registry is withdrawn.
    if(direct)check(false,404)
    const ids=db.all('SELECT id FROM items').map(x=>x.id)
    return {version:v,items:[],deleted:Number(query.get('since'))>0?ids:[],withdrawn:true,
      offline:offlinePackage(v,[],new Map(),at)}
  }
  if(direct){
    const row=current.items.find(x=>x.id===path.slice(7))
    check(row,404)
    return attachMedia(row,current.files.get(row.id),false)
  }
  const since=Number(query.get('since'))
  if(Number.isSafeInteger(since)&&since>0&&/^\d+$/.test(query.get('since'))&&
      db.one('SELECT 1 FROM package_holds WHERE start<=? AND end>?',since,since)){
    query=new URLSearchParams(query)
    query.set('since','0')
  }
  const projection=guide(db,path,query)
  const allowed=new Map(current.items.map(x=>[x.id,x]))
  const offline=offlinePackage(v,current.items,current.byId,at,current.files)
  const links=syncMerges(db,current,v,offline)
  // The phone holds unchanged records already. Send only reconstruction order
  // and presence of the optional empty photos array, authenticated by syncHash.
  if(query.get('compact')==='1'){
    offline.order=offline.sync.items.map(x=>[x.id,Object.hasOwn(x,'photos')])
    delete offline.sync
  }
  return {...projection,...links,items:projection.items.map(x=>
    attachMedia(allowed.get(x.id),current.files.get(x.id),query.get('lite')==='1')),
    offline}
}
