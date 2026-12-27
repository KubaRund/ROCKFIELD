import {check,object,text} from './db.mjs'
import {version} from './catalog.mjs'
import {currentRelease} from './distribution.mjs'
import {digest} from '../data-quality/catalog.mjs'

const latest=`SELECT r.* FROM collection_revisions r
  JOIN (SELECT id,MAX(revision) AS revision FROM collection_revisions GROUP BY id) USING(id,revision)
  ORDER BY id`
const only=(value,allowed)=>object(value)&&Object.keys(value).every(key=>allowed.includes(key))
const fields=['areaIds','sectorIds','rockIds','grades','routeTypes']

// No untrusted labels or expressions. Even filter values must occur in the
// approved catalogue. Keep grade and scale paired, including missing values.
function catalogue(db,registry){
  const release=currentRelease(db,registry,new Date().toISOString())
  if(!release)return null
  const items=new Map(release.items.map(x=>[x.id,x]))
  const options=new Map(fields.map(k=>[k,new Map()]))
  const routes=new Map()
  for(const route of items.values()){
    if(route.kind!=='route')continue
    const rock=items.get(route.parentId)
    const sector=items.get(rock.parentId)
    const area=items.get(sector.parentId)
    if([route,rock,sector,area].some(x=>x.visibility==='hidden'||!x.rights.online))continue
    const values={areaIds:area.id,sectorIds:sector.id,rockIds:rock.id,
      grades:route.grade?[route.scale??null,route.grade]:[null,null],routeTypes:route.routeType??null}
    const keys={}
    for(const field of fields){
      const value=values[field]
      keys[field]=JSON.stringify(value)
      options.get(field).set(keys[field],value)
    }
    routes.set(route.id,keys)
  }
  return {routes,options,approvalHash:digest([...release.approvalsById])}
}

function evaluate(current,selection){
  check(only(selection,['ids','conditions'])&&Object.keys(selection).length===1)
  if(Object.hasOwn(selection,'ids')){
    const {ids}=selection
    check(Array.isArray(ids)&&ids.length===new Set(ids).size&&ids.every(id=>current.routes.has(id)),
      422,'Vyberte různé veřejné cesty z aktuálního katalogu.')
    return ids
  }
  const filters=selection.conditions
  check(only(filters,fields)&&Object.keys(filters).length,422,'Zvolte alespoň jednu podmínku.')
  const matches=Object.entries(filters).map(([field,values])=>{
    check(Array.isArray(values)&&values.length)
    const keys=new Set(values.map(value=>JSON.stringify(value)))
    check(keys.size===values.length&&[...keys].every(k=>current.options.get(field).has(k)),
      422,'Volba není v aktuálním katalogu. Zkontrolujte podmínky.')
    return row=>keys.has(row[field])
  })
  return [...current.routes].filter(([,row])=>matches.every(test=>test(row))).map(([id])=>id).sort()
}

function resolve(row,current,v){
  const {id,revision,version}=row
  const meta={id,revision,version}
  if(!row.selection)return {...meta,status:'revoked'}
  if(!current)return {...meta,status:'blocked'}
  const status=version!==v?'stale':'blocked'
  try{
    const selection=JSON.parse(row.selection)
    const ids=evaluate(current,selection)
    if(version!==v||!ids.length||row.approvalHash!==current.approvalHash||JSON.stringify(ids)!==row.ids)
      return {...meta,status,selection}
    return {...meta,status:'published',selection,ids}
  }catch{return {...meta,status}}
}

export function readCollections(db,registry){
  const v=version(db)
  const current=catalogue(db,registry)
  const collections=[]
  if(current)for(const row of db.all(latest)){
    const entry=resolve(row,current,v)
    if(entry.status==='published')collections.push({id:entry.id,revision:entry.revision,ids:entry.ids})
  }
  return {version:v,collections}
}

function difference(before,ids){
  const old=new Map(before.map((id,i)=>[id,i]))
  const next=new Set(ids)
  return {previousCount:before.length,delta:ids.length-before.length,
    added:ids.filter(id=>!old.has(id)),removed:before.filter(id=>!next.has(id)),
    moved:ids.filter((id,i)=>old.has(id)&&old.get(id)!==i)}
}

export function editCollections(db,who,method,b,registry){
  check(who.role==='owner',403)
  const v=version(db)
  if(method==='GET'){
    const current=catalogue(db,registry)
    return {version:v,available:!!current,routeIds:current?[...current.routes.keys()]:[],
      options:current?Object.fromEntries([...current.options].map(([key,map])=>[key,[...map.values()]])):{},
      collections:db.all(latest).map(row=>resolve(row,current,v))}
  }
  check(method==='POST',404)
  const {id,revision,action,selection,reason}=b
  const allowed=['action','version','id','revision']
  if(action!=='revoke')allowed.push('selection')
  if(action!=='preview')allowed.push('reason')
  if(action==='publish')allowed.push('hash')
  check(['preview','publish','revoke'].includes(action)&&only(b,allowed))
  check(Number.isSafeInteger(id)&&id>=0&&Number.isSafeInteger(revision)&&revision>=0)
  check(b.version===v,409)
  const last=id?db.one('SELECT * FROM collection_revisions WHERE id=? ORDER BY revision DESC LIMIT 1',id):null
  check(id?last?.revision===revision:revision===0,409)
  // Bind new-collection previews to the next sequence number as well, so a
  // retried publish cannot allocate a second ID after a dropped response.
  const key=id||db.one('SELECT COALESCE(MAX(id),0)+1 AS id FROM collection_revisions').id
  if(action!=='preview')check(text(reason,500),422,'Uveďte důvod změny kolekce.')
  let ids=[],approvalHash=null
  if(action==='revoke'){
    // Emergency withdrawal must remain available if the registry is missing.
    check(last?.selection,409)
  }else{
    const current=catalogue(db,registry)
    check(current,422,'Platné schválení není dostupné.')
    ids=evaluate(current,selection)
    approvalHash=current.approvalHash
    const hash=digest({id,key,revision,version:v,selection,ids,approvalHash})
    if(action==='preview')return {ids,hash,...difference(last?JSON.parse(last.ids):[],ids)}
    check(ids.length,422,'Prázdnou kolekci nelze vydat.')
    check(hash===b.hash,409,'Podklady nebo výběr se změnily. Zopakujte náhled.')
  }
  // HTTP routing holds one BEGIN IMMEDIATE transaction for revision and audit.
  db.run('INSERT INTO collection_revisions VALUES(?,?,?,?,?,?)',
    key,revision+1,v,action==='revoke'?null:JSON.stringify(selection),JSON.stringify(ids),approvalHash)
  db.audit(who.username,'collection:'+action,String(key),
    [reason,'v'+v,'r'+revision+' → r'+(revision+1),'Počet '+ids.length].join(' · '))
  return {id:key,revision:revision+1,version:v}
}
