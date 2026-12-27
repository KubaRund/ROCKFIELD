import {randomUUID} from 'node:crypto'
import {check,text} from './db.mjs'
import {digest} from './auth.mjs'
import {area,validId,version,validate} from './catalog.mjs'

const ids=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=100&&xs.every(validId)&&new Set(xs).size===xs.length
const evidence=['proof','source','checkedAt','changedAt','expiresAt','rights','verified']
const manual=['parentId','restrictions','photos','id','kind','revision','demo']
const levels=['area','sector','rock','route']

// Never reconstruct a snapshot from client-provided facts. In particular a
// partially published import may contain proposals that were never accepted.
function candidate(row,original,busy) {
  const current=row.data
  const info={id:current.id,name:current.name,revision:current.revision,parentId:current.parentId}
  const conflict=message=>({info:{...info,conflict:message}})
  if([current,original?.item,original?.before].some(entry=>entry&&Object.hasOwn(entry,'attributes')))
    return conflict('Vlastní pole vyžadují samostatnou kontrolu zdroje, platnosti a práv.')
  if(original){
    if(original.status!=='published')return conflict('Návrh nebyl vydán.')
    if(!original.before)return conflict('Nový záznam bez předchůdce. Posuďte archivaci ručně.')
    if(row.archived||original.item.revision+1!==current.revision)
      return conflict('Pozdější zásah po revizi '+(original.item.revision+1)+'. Zachován aktuální stav.')
    if(!original.publishedFields||original.publishedFields.some(k=>manual.includes(k)))
      return conflict('Změna vazby, omezení nebo médií vyžaduje ruční kontrolu.')
    if(current.photos?.length)return conflict('Záznam s přílohami vyžaduje ruční kontrolu.')
  }else if(!row.archived)return conflict('Položka již není v archivu.')
  if(busy.has(current.id))return conflict('K této revizi již existuje rozpracovaný návrh.')
  const item=structuredClone(current)
  info.changes=[]
  if(original){
    for(const field of original.publishedFields){
      if(evidence.includes(field))continue
      info.changes.push({field,from:current[field]??null,to:original.before[field]??null})
      if(Object.hasOwn(original.before,field))item[field]=original.before[field]
      else delete item[field]
    }
    if(!info.changes.length)return conflict('Pouze změna dokladů. Vyžaduje ruční kontrolu.')
  }else if(item.restrictions){
    for(const rule of item.restrictions)rule.verified=false
  }
  delete item.photos
  for(const key of evidence)delete item[key]
  item.verified=false
  item.rights={online:false,offline:false,print:false,share:false,export:false}
  return {info,item,before:current}
}

export function restore(db,who,map,inScope,b,preview){
  const batch=b.batchId!==undefined
  check(batch?validId(b.batchId)&&b.archive===undefined:ids(b.archive))
  if(batch)check(who.role==='owner',403)
  const allowed=row=>row&&inScope(row.data)&&(!b.areaId||area(row.data,map)===b.areaId)
  const busy=new Set()
  for(const {data} of db.all('SELECT data FROM drafts')){
    const d=JSON.parse(data)
    if(d.status!=='published'&&map.get(d.item.id)?.data.revision===d.item.revision)busy.add(d.item.id)
  }
  let plans
  if(batch){
    const imported=db.one('SELECT ids FROM imports WHERE batch=?',b.batchId)
    check(imported,404)
    plans=JSON.parse(imported.ids).flatMap(id=>{
      const raw=db.one('SELECT data FROM drafts WHERE id=?',id)
      if(!raw)return b.areaId?[]:[{info:{conflict:'Nevydaný návrh byl odstraněn.'}}]
      const original=JSON.parse(raw.data)
      const row=map.get(original.item.id)
      if(!row)return b.areaId?[]:[{info:{conflict:'Položka není vydaná.'}}]
      return allowed(row)?[candidate(row,original,busy)]:[]
    })
  }else{
    plans=b.archive.map(id=>{
      const row=map.get(id)
      check(allowed(row),403)
      return candidate(row,null,busy)
    }).sort((a,b)=>levels.indexOf(a.before?.kind)-levels.indexOf(b.before?.kind))
  }
  const rows=plans.map(p=>p.info)
  const v=version(db)
  const stamp=digest(JSON.stringify([who.username,b.batchId,b.areaId,b.archive,v,rows])).toString('hex')
  const target=batch?b.batchId:'v'+v
  if(preview){
    db.audit(who.username,'restore:preview',target,String(rows.length))
    return {rows,stamp,version:v}
  }
  check(ids(b.ids)&&b.confirmed===true&&text(b.reason,500))
  const selected=plans.filter(p=>p.item&&b.ids.includes(p.item.id))
  check(stamp===b.stamp&&selected.length===b.ids.length,409,'Výběr se změnil nebo obsahuje konflikt. Opakujte náhled.')
  const group=randomUUID()
  const draftIds=selected.map(({before,item})=>{
    const id=randomUUID()
    const restore={group,pending:true,batchId:b.batchId,version:v}
    const draft={id,item,before,author:who.username,reason:b.reason,status:'draft',reviewer:null,comment:'',restore}
    db.run('INSERT INTO drafts VALUES(?,?)',id,JSON.stringify(draft))
    db.audit(who.username,'restore:draft',item.id,[group,id,'r'+item.revision].join(' · '))
    return id
  })
  db.audit(who.username,batch?'restore:batch':'restore:archive',target,group+' · '+b.reason)
  return {ok:true,ids:draftIds,id:draftIds[0]}
}

export function reproof(d,b,map,test){
  check(d.status==='draft'&&d.restore?.pending,409)
  check(Object.keys(b).every(k=>evidence.includes(k)))
  check(b.verified===true&&text(b.proof)&&text(b.source)&&Date.parse(b.checkedAt)<=Date.now()&&
    Date.parse(b.expiresAt)>Date.now()&&(!b.changedAt||Date.parse(b.changedAt)<=Date.parse(b.checkedAt)),
    422,'Doplňte nové ověření, doklad, citaci, kontrolu a budoucí expiraci.')
  const item={...d.item,...b}
  if(d.before.changedAt===null&&item.changedAt===undefined)item.changedAt=null
  validate(item,map,test)
  // Match reviewPreview's JSON key order for exact independent registry checks.
  d.item=Object.fromEntries([...new Set([...Object.keys(d.before),...Object.keys(item)])]
    .filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]]))
  d.restore.pending=false
}
