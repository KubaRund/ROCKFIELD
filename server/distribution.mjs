import {readFileSync,statSync} from 'node:fs'
import {check} from './db.mjs'
import {records,visible,guide,version} from './catalog.mjs'
import {checkRelease} from '../data-quality/catalog.mjs'
import {buildPackage,applyPackage} from '../data-quality/sync.mjs'

// The registry is provisioned out of band. No HTTP handler can create a grant.
function readGrants(path){
  if(!path)return []
  if(statSync(path).size>8*1024*1024)throw Error('registry size')
  const rows=JSON.parse(readFileSync(path,'utf8'))
  if(!Array.isArray(rows)||new Set(rows.map(g=>g.id)).size!==rows.length)throw Error('invalid registry')
  return rows
}
export function candidate(item,map){
  const copy=visible(item,map)
  if(copy.rights.export===false)delete copy.rights.export
  for(const key of ['surface','inclination','width','terrain','routeType','order']){
    if(copy[key]==null)delete copy[key]
  }
  return copy
}
function snapshot(db,registry,at){
  const map=records(db)
  const items=[...map.values()].filter(r=>!r.archived).map(r=>candidate(r.data,map))
  const grants=readGrants(registry)
  const byId=new Map(grants.map(g=>[g.id,g]))
  const approvals=items.map(x=>byId.get(x.id))
  const reviews=new Map()
  for(const entry of db.all('SELECT data FROM drafts ORDER BY rowid')){
    const d=JSON.parse(entry.data)
    if(d.status==='published')reviews.set(d.item.id,d)
  }
  for(const row of items){
    const grant=byId.get(row.id)
    const d=reviews.get(row.id)
    if(!grant||!d||d.item.revision+1!==row.revision||grant.reviewer!==d.reviewer||
      d.author===grant.reviewer||grant.evidence!==map.get(row.id).data.proof||
      Date.parse(grant.until)<Date.parse(row.expiresAt))throw Error('insufficient coverage')
  }
  checkRelease(items,approvals,{at,use:'online'})
  return {items,approvals,byId}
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
