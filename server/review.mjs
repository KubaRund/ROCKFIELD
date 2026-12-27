import {isDeepStrictEqual} from 'node:util'
import {check,text} from './db.mjs'
import {validId,version,visible} from './catalog.mjs'
import {verify} from './auth.mjs'

const atomic=[
  ['grade','scale','gradeOrder'],
  ['lat','lon','visibility'],
  ['parentId','photos','restrictions']
]
const provenance=['source','proof','verified','checkedAt','changedAt','expiresAt','rights']

// Revise a snapshot rather than applying a user-supplied patch to the live row.
export function selection(draft,requested,publish=false) {
  const {before,item}=draft
  const keys=new Set([...Object.keys(before||{}),...Object.keys(item)])
  const changes=[...keys].filter(k=>k!=='revision'&&!isDeepStrictEqual(before?.[k]??null,item[k]??null))
  const allowed=publish?draft.approvedFields:changes
  check(Array.isArray(allowed),409,'Je nutná nová kontrola')
  const fields=requested===undefined?allowed:requested
  check(Array.isArray(fields)&&fields.length>0&&fields.length<=changes.length&&
    fields.every(k=>changes.includes(k)&&allowed.includes(k))&&new Set(fields).size===fields.length,
    422,'Vyberte změněná a povolená pole bez duplicit')
  if(!before||changes.some(k=>provenance.includes(k))) {
    check(fields.length===changes.length,422,'Nový záznam nebo změna původu a práv vyžaduje kontrolu celku')
  }
  for(const group of atomic) {
    if(!group.some(k=>fields.includes(k)))continue
    check(group.every(k=>!changes.includes(k)||fields.includes(k)),422,'Vyberte společně změny polí '+group.join(', '))
  }
  if(fields.length===changes.length)return {fields,entry:item}
  const entry={...before}
  for(const field of fields) {
    if(Object.hasOwn(item,field))entry[field]=item[field]
    else delete entry[field]
  }
  return {fields,entry}
}

function exportable(item,map,time) {
  let row=map.get(item)
  for(let n=0;n<4&&row&&!row.archived;n++) {
    const x=row.data
    if(x.demo!==false||x.verified!==true||!text(x.proof)||!text(x.source)||
       x.rights?.online!==true||x.rights?.export!==true||!(Date.parse(x.checkedAt)<=time)||
       (x.expiresAt!=null&&!(Date.parse(x.expiresAt)>time)))return false
    if(x.kind==='area')return true
    row=map.get(x.parentId)
  }
  return false
}

export function exportText(db,who,map,b) {
  check(who.role==='owner',403)
  check(Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length<=500&&b.ids.every(validId)&&
    new Set(b.ids).size===b.ids.length&&text(b.reason,500),422,'Vyberte 1 až 500 položek a účel')
  verify(db,who.username,b,true)
  const items=[],omitted=[],time=Date.now(),v=version(db)
  for(const id of b.ids) {
    if(!exportable(id,map,time)) {omitted.push(id);continue}
    const {photos,...plain}=map.get(id).data
    items.push(visible(plain,map))
  }
  db.audit(who.username,'export','v'+v+' '+items.map(x=>x.id).join(','),
    b.reason+' · '+items.length+'/'+b.ids.length)
  return {version:v,items,omitted}
}
