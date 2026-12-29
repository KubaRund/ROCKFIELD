import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {ApiError,check,object,text} from './db.mjs'
import {area,records,validId,validate,version} from './catalog.mjs'
import {compareConversion} from './conversion.mjs'
import {digest} from '../data-quality/catalog.mjs'

const shape=(x,fields)=>check(object(x)&&Object.keys(x).every(k=>fields.includes(k)))
const ids=list=>Array.isArray(list)&&list.length>0&&list.length<=100&&
  list.every(validId)&&new Set(list).size===list.length
const stale='Změnil se návrh, vydání nebo definice. Načtěte nové porovnání.'

// The original row is authoritative. Never accept a client-supplied item, a
// second attribute, permissions, a classification or a media reference.
function compareRow(map,item,from,to,busy,input,test){
  const before=item.attributes?.find(a=>a.definition.id===from.id)
  const row={id:item.id,name:item.name,revision:item.revision}
  const blocked=conflict=>({row:{...row,blocked:true,conflict}})
  if(!before||!isDeepStrictEqual(before.definition,from))return blocked('Původní údaj nebo jeho revize chybí.')
  if((from.areaId&&from.areaId!==area(item,map))||(to.areaId&&to.areaId!==area(item,map)))
    return blocked('Rozsah pole neodpovídá oblasti položky.')
  if(item.photos?.length)return blocked('Položku s přílohami zkontrolujte jednotlivě.')
  if(item.attributes.some(a=>a.definition.id===to.id))return blocked('Cílový údaj je již vyplněný. Zkontrolujte jej jednotlivě.')
  if(busy.has(item.id))return blocked('K této revizi již existuje rozpracovaný návrh.')
  row.before={value:before.value,checkedAt:before.checkedAt,source:before.source}
  if(!input)return {row}
  check(input.revision===item.revision,409,stale)
  const {value,checkedAt,proof,source,verified}=input
  try{
    check(text(proof)&&verified===true&&source===item.source,422,
      'Doplňte odpovídající citaci, doklad a ověření hodnoty i práv.')
    const attribute={definition:to,value,source,checkedAt,verified}
    const {attributes,losses}=compareConversion(map,item,{attribute,from:from.id,checkedAt})
    const proposal={...item,attributes,checkedAt,proof}
    validate(proposal,map,test)
    if(from.label!==to.label)losses.push('Změna popisku · '+from.label+' → '+to.label)
    if(from.areaId!==to.areaId)losses.push('Změna rozsahu · '+(from.areaId||'globální')+' → '+(to.areaId||'globální'))
    if(!isDeepStrictEqual(from.choices,to.choices))losses.push('Změna dostupných voleb nebo jejich pořadí.')
    if(!from.filter&&to.filter)losses.push('Hodnota bude nově dostupná ve filtrech.')
    return {row:{...row,after:{value,source,checkedAt},losses},proposal}
  }catch(err){
    if(!(err instanceof ApiError)||err.status!==422)throw err
    return {row:{...row,conflict:err.message}}
  }
}

function compare(db,b,test){
  shape(b,['from','to','areaId','ids','version','fromRevision','toRevision','entries'])
  const map=records(db)
  const from=map.definitions.get(b.from),to=map.definitions.get(b.to)
  const v=version(db)
  const exact=b.entries!==undefined
  if(exact)check(v===b.version&&from&&to&&from.revision===b.fromRevision&&to.revision===b.toRevision,409,stale)
  check(from&&to&&from.id!==to.id&&from.kind===to.kind&&from.type!=='scale'&&to.type!=='scale',
    422,'Zvolte dvě různá vlastní pole stejné úrovně mimo stupnice.')
  if(b.areaId!==undefined){
    const root=map.get(b.areaId)
    check(root&&!root.archived&&root.data.kind==='area',403)
  }
  check(b.ids===undefined?!!b.areaId:ids(b.ids))
  const items=b.ids?b.ids.map(id=>{
    const row=map.get(id)
    check(row&&!row.archived&&(!b.areaId||area(row.data,map)===b.areaId),403)
    return row.data
  }):[...map.values()].filter(r=>!r.archived&&area(r.data,map)===b.areaId&&
    r.data.attributes?.some(a=>a.definition.id===b.from)).map(r=>r.data)
  check(items.length<=100,422,'Oblast obsahuje přes 100 položek s tímto údajem. Vyberte jednotlivá ID.')
  const inputs=new Map()
  if(exact){
    check(Array.isArray(b.entries)&&ids(b.entries.map(r=>r?.id)))
    for(const input of b.entries){
      shape(input,['id','revision','value','verified','source','checkedAt','proof'])
      check(items.some(i=>i.id===input.id),403)
      inputs.set(input.id,input)
    }
  }
  const busy=new Set()
  for(const {data} of db.all('SELECT data FROM drafts')){
    const draft=JSON.parse(data)
    if(draft.status!=='published'&&draft.item.revision===map.get(draft.item.id)?.data.revision)busy.add(draft.item.id)
  }
  const proposals=new Map()
  const rows=items.map(item=>{
    const {row,proposal}=compareRow(map,item,from,to,busy,inputs.get(item.id),test)
    if(proposal)proposals.set(item.id,{item:proposal,before:item,losses:row.losses})
    return row
  })
  const view={from,to,rows,version:v}
  return {view,proposals,fingerprint:digest([b,view])}
}

// Called inside the same BEGIN IMMEDIATE transaction as the route and audit.
// A preview stores no original value or evidence, just its exact digest.
export function batchConversion(db,author,b,test,preview){
  check(Buffer.byteLength(JSON.stringify(b))<=1048576,413)
  if(preview){
    const {view,proposals,fingerprint}=compare(db,b,test)
    db.run('DELETE FROM conversion_batches WHERE ids IS NULL AND (username=? OR expires<=?)',author,Date.now())
    if(proposals.size){
      view.stamp=randomUUID()
      view.expires=Date.now()+15*60_000
      db.run('INSERT INTO conversion_batches VALUES(?,?,?,?,NULL,NULL)',view.stamp,author,fingerprint,view.expires)
    }
    db.audit(author,'definition:batch-preview',b.from+' → '+b.to,'v'+view.version+' · '+proposals.size+'/'+view.rows.length)
    return view
  }
  shape(b,['proposal','stamp','confirmed','reason','selected'])
  check(b.confirmed===true&&text(b.reason,500)&&text(b.stamp,80)&&
    Array.isArray(b.selected)&&ids(b.selected.map(s=>s?.id)))
  const stored=db.one('SELECT * FROM conversion_batches WHERE username=? AND stamp=?',author,b.stamp)
  check(stored,409,stale)
  const confirmed=digest(b)
  if(stored.ids){
    check(stored.confirmed===confirmed,409,stale)
    const previous=JSON.parse(stored.ids)
    return {ok:true,ids:previous,id:previous[0]}
  }
  check(stored.expires>Date.now(),409,'Náhled vypršel. Porovnejte dávku znovu.')
  const {view,proposals,fingerprint}=compare(db,b.proposal,test)
  check(stored.fingerprint===fingerprint,409,stale)
  const {from,to}=b.proposal
  const created=b.selected.map(selection=>{
    shape(selection,['id','resolution'])
    const candidate=proposals.get(selection.id)
    check(candidate,422,'Vyberte pouze ověřené položky bez konfliktů.')
    const {item,before,losses}=candidate
    const resolution=selection.resolution??''
    check(typeof resolution==='string'&&resolution.length<=500&&(!losses.length||text(resolution,500)),
      422,'Vysvětlete řešení ztrát pro položku '+item.id+'.')
    const conversion={from,to,losses,resolution,batchId:b.stamp,version:view.version}
    const id=randomUUID()
    const draft={id,item,before,author,reason:b.reason,conversion,status:'draft',reviewer:null,comment:''}
    db.run('INSERT INTO drafts VALUES(?,?)',id,JSON.stringify(draft))
    db.audit(author,'definition:convert',item.id,[from+' → '+to,'r'+item.revision,b.stamp,id].join(' · '))
    return id
  })
  db.run('UPDATE conversion_batches SET confirmed=?,ids=? WHERE stamp=?',confirmed,JSON.stringify(created),b.stamp)
  db.audit(author,'definition:batch',b.stamp,['v'+view.version,from+' → '+to,created.length,b.reason].join(' · '))
  return {ok:true,ids:created,id:created[0]}
}
