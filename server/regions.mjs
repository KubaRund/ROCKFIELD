import {randomUUID} from 'node:crypto'
import {check,text} from './db.mjs'
import {validId,version} from './catalog.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {currentRelease,offlinePackage} from './distribution.mjs'

// Persist selectors and integrity locks only. A past approval never serves as
// an alternate data source if the live registry or catalogue is unavailable.
function build(current,v,at,id,selection){
  const {areaIds,withMedia,withTopo}=selection
  const areas=new Set(areaIds)
  const {items,byId,approvalsById}=current
  const rows=items.filter(x=>areas.has(byId.get(x.id).scope))
  const names=new Map(rows.filter(x=>x.kind==='area'&&x.rights.offline).map(x=>[x.id,x.name]))
  check(names.size===areas.size,422,'Vyberte vydané oblasti s právem offline.')
  const pkg=offlinePackage(v,rows,byId,at,withMedia?current.files:undefined,withTopo)
  const photos=pkg.sync.items.flatMap(x=>x.photos||[])
  const lines=photos.reduce((n,p)=>n+p.lines.length,0)
  check(!withMedia||photos.length,422,'Ve výběru nejsou povolené fotografie. Zvolte pouze text.')
  check(!withTopo||lines,422,'Ve výběru nejsou povolené linie. Zvolte variantu bez topo.')
  const mediaBytes=photos.reduce((n,p)=>n+p.bytes,0)
  const {reviewAt,targetHash:hash}=pkg.manifest
  const info={id,name:areaIds.map(k=>names.get(k)).join(' · '),...selection,version:v,
    count:pkg.sync.items.length,bytes:Buffer.byteLength(JSON.stringify(pkg)),mediaBytes,hash,reviewAt}
  const approvalHash=digest(rows.map(x=>approvalsById.get(x.id)))
  const omitted=rows.length-info.count
  const omittedPhotos=rows.reduce((n,x)=>n+(current.files.get(x.id)?.length||0),0)-photos.length
  return {pkg,info,approvalHash,coverage:{omitted,omittedPhotos,photos:photos.length,lines}}
}

function resolve(current,v,at,row){
  if(!current||row.version!==v||row.status==='revoked')return null
  try{
    const built=build(current,v,at,row.id,JSON.parse(row.selection))
    if(built.info.hash!==row.hash||built.approvalHash!==row.approvalHash||
      built.info.reviewAt!==row.reviewAt||Date.parse(row.prepared)>Date.parse(at))return null
    built.pkg.manifest.generatedAt=row.prepared
    return built
  }catch{return null}
}

export function regionHistory(db,v,current,at){
  return db.all('SELECT * FROM regional_packages ORDER BY rowid DESC').map(row=>{
    const verified=resolve(current,v,at,row)
    const status=row.status==='revoked'?'revoked':row.version!==v?'stale':verified?row.status:'blocked'
    return {id:row.id,version:row.version,hash:row.hash,status,prepared:row.prepared,
      ...verified?.info,...verified?.coverage}
  })
}

export function readRegions(db,path,registry){
  const at=new Date().toISOString()
  const current=currentRelease(db,registry,at)
  const v=version(db)
  const sql="SELECT * FROM regional_packages WHERE status='issued' AND version=?"
  if(path==='/packages'){
    const rows=current?db.all(sql+' ORDER BY rowid DESC',v):[]
    return {version:v,packages:rows.map(r=>resolve(current,v,at,r)?.info).filter(Boolean)}
  }
  const row=db.one(sql+' AND id=?',v,path.slice('/packages/'.length))
  const edition=row&&resolve(current,v,at,row)
  check(edition,404)
  return edition.pkg
}

export function manageRegions(db,who,b,registry){
  check(who.role==='owner',403)
  const {action,reason}=b
  check(['prepare','issue','revoke'].includes(action)&&text(reason,500))
  const v=version(db)
  check(b.version===v,409)
  const at=new Date().toISOString()
  const audit=(id,hash)=>db.audit(who.username,'region:'+action,id,[reason,'v'+v,hash].join(' · '))
  if(action==='prepare'){
    const {areaIds,withMedia,withTopo}=b
    check(Array.isArray(areaIds)&&areaIds.length>0&&areaIds.every(validId)&&
      new Set(areaIds).size===areaIds.length&&typeof withMedia==='boolean'&&
      typeof withTopo==='boolean'&&(!withTopo||withMedia))
    const selection={areaIds:areaIds.toSorted(),withMedia,withTopo}
    const current=currentRelease(db,registry,at)
    check(current,422,'Distribuce nebo nezávislé schválení není dostupné.')
    const id=randomUUID()
    const {info,approvalHash}=build(current,v,at,id,selection)
    db.run("INSERT INTO regional_packages VALUES(?,?,?,?,?,?,?,'prepared')",
      id,v,JSON.stringify(selection),at,info.hash,approvalHash,info.reviewAt)
    audit(id,info.hash)
    return info
  }
  check(validId(b.id))
  const row=db.one('SELECT * FROM regional_packages WHERE id=?',b.id)
  check(row&&row.status!=='revoked'&&row.hash===b.hash,409)
  if(action==='issue'){
    check(row.status==='prepared'&&resolve(currentRelease(db,registry,at),v,at,row),409,
      'Vydání se změnilo. Obnovte přehled a sestavte nový výběr.')
    check(!db.one("SELECT 1 FROM regional_packages WHERE status='issued' AND version=? AND selection=? AND approvalHash=?",
      v,row.selection,row.approvalHash),409,'Tento výběr již byl vydán.')
  }
  db.run('UPDATE regional_packages SET status=? WHERE id=?',action==='issue'?'issued':'revoked',b.id)
  audit(b.id,row.hash)
  return {ok:true}
}
