import {readFileSync,statSync} from 'node:fs'
import {check} from './db.mjs'
import {records,visible,guide,version,validate} from './catalog.mjs'
import {checkRelease,digest} from '../data-quality/catalog.mjs'
import {buildPackage,applyPackage} from '../data-quality/sync.mjs'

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
    media:!restricted,packages:owner&&restricted
  }
}
export function candidate(item,map){
  const copy=visible(item,map)
  if(copy.rights.export===false)delete copy.rights.export
  for(const key of ['surface','inclination','width','terrain','routeType','order']){
    if(copy[key]==null)delete copy[key]
  }
  return copy
}
function snapshot(db,registry,at,incoming=[],author=null){
  const map=records(db)
  const proposals=new Map()
  for(const entry of incoming){
    validate(entry,map,false)
    if(proposals.has(entry.id))throw Error('duplicate proposal')
    proposals.set(entry.id,entry)
  }
  for(const entry of incoming)map.set(entry.id,{data:{...entry,revision:entry.revision+1},archived:false})
  const items=[...map.values()].filter(r=>!r.archived).map(r=>candidate(r.data,map))
  const grants=new Map(readGrants(registry).map(g=>[g.id+':'+g.sha256,g]))
  const byId=new Map()
  const reviews=new Map()
  for(const entry of db.all('SELECT data FROM drafts ORDER BY rowid')){
    const d=JSON.parse(entry.data)
    if(d.status==='published')reviews.set(d.item.id,d)
  }
  for(const row of items){
    const {intakeSha256,...grant}=grants.get(row.id+':'+digest(row))
    const proposal=proposals.get(row.id)
    if(proposal&&intakeSha256!==digest(proposal))throw Error('intake mismatch')
    const d=proposal?{author,item:proposal,reviewer:grant.reviewer}:reviews.get(row.id)
    if(!grant||!d||d.item.revision+1!==row.revision||grant.reviewer!==d.reviewer||
      d.author===grant.reviewer||grant.evidence!==map.get(row.id).data.proof||
      Date.parse(grant.until)<Date.parse(row.expiresAt))throw Error('insufficient coverage')
    byId.set(row.id,grant)
  }
  const approvals=[...byId.values()]
  checkRelease(items,approvals,{at,use:'online'})
  return {items,approvals,byId}
}
export function authorizeTransfer(db,who,path,b,registry){
  check(who.role==='owner',403)
  if(path==='/import')check(Buffer.byteLength(JSON.stringify(b))<=1048576,413)
  try{
    const grants=readGrants(registry)
    if(path==='/import'){
      if(!Array.isArray(b.items)||!b.items.length||b.items.length>100||
          b.items.some(x=>x.photos?.length)||!grants.some(g=>g.intakeSha256))throw Error('no intake')
      const current=records(db)
      for(const row of b.items){
        const before=current.get(row.id)
        if(before&&(before.archived||before.data.photos?.length||before.data.parentId!==row.parentId))
          throw Error('import scope')
      }
      snapshot(db,registry,new Date().toISOString(),b.items,who.username)
    }else{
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
function offlinePackage(v,items,byId,at){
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
  return pkg
}
export function distribution(db,path,query,registry){
  const at=new Date().toISOString()
  const v=version(db)
  const direct=path.startsWith('/items/')
  let current
  try{current=snapshot(db,registry,at)}catch{
    // Do not leak or prolong a previous release when the registry is withdrawn.
    if(direct)check(false,404)
    const ids=[...records(db)].filter(([,r])=>!r.archived).map(([id])=>id)
    return {version:v,items:[],deleted:Number(query.get('since'))>0?ids:[],withdrawn:true,
      offline:offlinePackage(v,[],new Map(),at)}
  }
  if(direct){
    const row=current.items.find(x=>x.id===path.slice(7))
    check(row,404)
    return row
  }
  const projection=guide(db,path,query)
  const allowed=new Map(current.items.map(x=>[x.id,x]))
  const offline=offlinePackage(v,current.items,current.byId,at)
  // The phone holds unchanged records already. Send only reconstruction order
  // and presence of the optional empty photos array, authenticated by syncHash.
  if(query.get('compact')==='1'){
    offline.order=offline.sync.items.map(x=>[x.id,Object.hasOwn(x,'photos')])
    delete offline.sync
  }
  return {...projection,items:projection.items.map(x=>allowed.get(x.id)),
    offline}
}
