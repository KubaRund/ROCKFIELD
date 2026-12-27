import {randomUUID} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import {check,object,text,now} from './db.mjs'
import {records,version,validId} from './catalog.mjs'
import {activeRole} from './auth.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {instant} from '../data-quality/time.mjs'

// A link is a separately reviewed claim. Neither row becomes a source of
// replacement fields, and no existing foreign key or private record moves.
const identity=new Set(['id','revision','name','aliases','source','checkedAt','changedAt','expiresAt','order'])
const owner=(db,name)=>db.one('SELECT role FROM accounts WHERE username=?',name)?.role==='owner'&&activeRole(db,name)
const only=(value,keys)=>object(value)&&Object.keys(value).every(key=>keys.includes(key))
function evidence(path){
  try{
    if(!path||statSync(path).size>2097152)return new Map()
    const rows=JSON.parse(readFileSync(path,'utf8'))
    const grants=new Map(rows.map(g=>[g.id,g]))
    if(grants.size===rows.length)return grants
  }catch{ /* an unavailable external register grants nothing */ }
  return new Map()
}
function proof(row,grants){
  try{
    const g=grants.get(row.id)
    if(!only(g,['id','source','target','version','fingerprint','reviewer','approved','authentic',
      'checkedAt','until','evidence','offline']))return
    const time=Date.now()
    if(['source','target','version','fingerprint','reviewer'].every(k=>g[k]===row[k])&&
       g.approved===true&&g.authentic===true&&text(g.evidence)&&typeof g.offline==='boolean'&&
       instant(row.createdAt)<=instant(g.checkedAt)&&instant(g.checkedAt)<=time&&time<instant(g.until))return g
  }catch{ /* invalid dates */ }
}

function context(db,release,v){
  if(!release)return null
  const items=new Map(release.items.map(x=>[x.id,x]))
  const raw=records(db)
  const grants=evidence(db.mergeRegistry)
  const approvals=digest([...release.approvalsById])
  return {db,v,items,raw,grants,approvals,release}
}

function impactOf(ctx,source,target){
  const {db,v,release,items}=ctx
  const affected=new Set([source,target])
  for(const kind of ['sector','rock','route']){
    for(const item of items.values())if(item.kind===kind&&affected.has(item.parentId))affected.add(item.id)
  }
  const areas=new Set([source,target].map(id=>release.byId.get(id).scope))
  const collections=db.all(`SELECT c.id,c.revision,c.ids FROM collection_revisions c
    JOIN (SELECT id,MAX(revision) AS revision FROM collection_revisions GROUP BY id) USING(id,revision)
    WHERE c.version=? AND c.selection IS NOT NULL ORDER BY c.id`,v)
    .filter(c=>JSON.parse(c.ids).some(id=>affected.has(id)))
  const packages=db.all("SELECT id,selection FROM regional_packages WHERE version=? AND status='issued' ORDER BY id",v)
    .filter(p=>JSON.parse(p.selection).areaIds.some(id=>areas.has(id)))
  const refs=(sql,accept)=>db.all(sql).filter(x=>accept(JSON.parse(x.data))).length
  const tasks=refs('SELECT data FROM tasks',t=>affected.has(t.itemId))
  const drafts=refs('SELECT data FROM drafts',d=>d.status!=='published'&&affected.has(d.item.id))
  const reports=db.all("SELECT json_extract(data,'$.itemId') AS itemId FROM reports")
    .filter(r=>affected.has(r.itemId)).length
  const topo=[...release.files.values()].flat().flatMap(p=>p.lines).filter(l=>affected.has(l.routeId)).length
  return {impact:{descendants:affected.size-2,topo,collections:collections.length,packages:packages.length,tasks,drafts,reports},
    references:digest({collections,packages})}
}

function preview(ctx,source,target){
  check(ctx,422,'Distribuce nebo nezávislé schválení není dostupné.')
  const {items,raw,approvals,v,release}=ctx
  const a=items.get(source),b=items.get(target)
  check(a&&b&&source!==target&&a.kind===b.kind&&a.parentId===b.parentId,
    422,'Zvolte dva různé vydané záznamy stejného typu se stejným rodičem.')
  const fields=[]
  const conflicts=[]
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
    const left=a[key]??null,right=b[key]??null
    const different=JSON.stringify(left)!==JSON.stringify(right)
    fields.push({key,left,right,different})
    if(different&&!identity.has(key))conflicts.push(key)
  }
  // Truncated or hidden positions must not compare equal by accident.
  const first=raw.get(source).data,second=raw.get(target).data
  if(first.lat!==second.lat||first.lon!==second.lon)conflicts.push('position')
  const photoIds=id=>(release.files.get(id)||[]).map(p=>p.sha256)
  if(digest(photoIds(source))!==digest(photoIds(target)))conflicts.push('photos')
  const {impact,references}=impactOf(ctx,source,target)
  const fingerprint=digest({version:v,source,target,first:digest(first),second:digest(second),approvals,references})
  return {version:v,source,target,sourceRevision:a.revision,targetRevision:b.revision,
    fields,conflicts,impact,fingerprint}
}

function verified(ctx,row){
  if(!ctx||row.status!=='active'||row.version!==ctx.v||row.author===row.reviewer)return
  try{
    const g=proof(row,ctx.grants)
    if(!g||digest(g)!==row.grantHash||!owner(ctx.db,row.author)||!owner(ctx.db,row.reviewer))return
    const p=preview(ctx,row.source,row.target)
    if(p.conflicts.length||p.fingerprint!==row.fingerprint)return
    const {source,target,sourceRevision,targetRevision}=p
    const until=new Date(Math.min(instant(g.until),instant(ctx.items.get(source).expiresAt),
      instant(ctx.items.get(target).expiresAt))).toISOString()
    return {link:{source,target,sourceRevision,targetRevision,until},offline:g.offline}
  }catch{ /* fail closed on broken dependencies */ }
}

function compatible(db,source,target,except=''){
  // Multiple duplicates may point at one primary, but no chains or cycles.
  return !db.one(`SELECT 1 FROM merge_cases WHERE status IN ('pending','active')
    AND id<>? AND (source=? OR source=? OR target=?)`,except,source,target,source)
}

export function syncMerges(db,release,v,offline){
  const rows=db.all("SELECT * FROM merge_cases WHERE status='active' AND version=? ORDER BY id",v)
  if(!rows.length)return {}
  const ctx=context(db,release,v)
  const merges=[],items=[]
  const allowed=new Set(offline.sync.items.map(x=>x.id))
  for(const row of rows){
    if(!compatible(db,row.source,row.target,row.id))continue
    const value=verified(ctx,row)
    if(!value)continue
    merges.push(value.link)
    if(value.offline&&allowed.has(row.source)&&allowed.has(row.target))items.push(value.link)
  }
  if(items.length)offline.merges={items,hash:digest({targetHash:offline.manifest.targetHash,items})}
  return merges.length?{merges}:{}
}

const result=({id,version,revision,source,target,status,fingerprint})=>
  ({id,version,revision,source,target,status,fingerprint})
export function manageMerges(db,who,method,body,read){
  check(who.role==='owner',403)
  const v=version(db)
  if(method==='GET'){
    const ctx=context(db,read(),v)
    const cases=db.all('SELECT * FROM merge_cases ORDER BY rowid DESC').map(row=>({
      ...result(row),author:row.author,reviewer:row.reviewer,updatedAt:row.updatedAt,
      effective:!!verified(ctx,row)&&compatible(db,row.source,row.target,row.id)
    }))
    return {version:v,eligibleIds:ctx?[...ctx.items.keys()]:[],cases}
  }
  check(method==='POST',404)
  const {action,source,target,reason,fingerprint}=body
  check(['preview','submit','approve','reject','revoke'].includes(action))
  check(body.version===v,409)
  const actor=who.username
  const audit=row=>db.audit(actor,'merge:'+action,row.id,
    [reason,row.source+' → '+row.target,'v'+v,'r'+row.revision,row.fingerprint].join(' · '))
  if(action!=='preview')check(text(reason,500),422,'Doplňte důvod rozhodnutí.')
  if(action==='preview'||action==='submit'){
    check(only(body,['action','source','target','version','fingerprint','reason'])&&validId(source)&&validId(target))
    const p=preview(context(db,read(),v),source,target)
    if(action==='preview')return p
    check(!p.conflicts.length,422,'Nejprve nezávisle ověřte rozdílné údaje.')
    check(fingerprint===p.fingerprint&&compatible(db,source,target),409)
    const id=randomUUID(),at=now()
    db.run(`INSERT INTO merge_cases VALUES(?,?,?,?,1,'pending',?,NULL,?,NULL,?,?)`,
      id,v,source,target,actor,fingerprint,at,at)
    const row={...p,id,revision:1,status:'pending'}
    audit(row)
    return result(row)
  }
  check(only(body,['action','version','id','revision','fingerprint','reason'])&&validId(body.id))
  const row=db.one('SELECT * FROM merge_cases WHERE id=?',body.id)
  check(row&&row.revision===body.revision&&row.fingerprint===fingerprint&&
    row.status===(action==='revoke'?'active':'pending'),409)
  if(action==='approve'){
    check(row.author!==actor&&owner(db,row.author),403)
    check(row.version===v&&compatible(db,row.source,row.target,row.id),409)
    row.reviewer=actor
    const ctx=context(db,read(),v)
    const p=preview(ctx,row.source,row.target)
    check(p.fingerprint===fingerprint&&!p.conflicts.length,409)
    const g=proof(row,ctx.grants)
    check(g,422,'Není doložena shoda přesně těchto záznamů a jejich oprávnění.')
    row.grantHash=digest(g)
  }else if(action==='reject')row.reviewer=actor
  // Withdrawal and rejection never redistribute a previous revision.
  row.status={approve:'active',reject:'rejected',revoke:'revoked'}[action]
  row.revision++
  db.run('UPDATE merge_cases SET status=?,revision=?,reviewer=?,grantHash=?,updatedAt=? WHERE id=?',
    row.status,row.revision,row.reviewer,row.grantHash,now(),row.id)
  audit(row)
  return result(row)
}
