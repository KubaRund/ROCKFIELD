import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {check,text,object} from './db.mjs'
import {area} from './catalog.mjs'
import {validateDefinedFields} from './definitions.mjs'
import {digest} from '../data-quality/catalog.mjs'

const array=value=>Array.isArray(value)?value:[value]
function changes(before,after){
  const losses=[]
  const a=before.definition,b=after.definition
  const old=array(before.value).map(String),next=array(after.value).map(String)
  if(a.unit!==b.unit)losses.push('Změna jednotky · '+(a.unit||'bez jednotky')+' → '+(b.unit||'bez jednotky'))
  if(a.type!==b.type)losses.push('Změna typu · ověřte, že zůstal zachován význam údaje.')
  if(a.filter&&!b.filter)losses.push('Nové pole nelze použít jako filtr.')
  for(const value of old)if(!next.includes(value))losses.push('Nepřenesená hodnota · '+value)
  for(const value of next)if(!old.includes(value))losses.push('Nová hodnota · '+value)
  if(old.length===next.length&&old.some((v,i)=>v!==next[i])&&old.every(v=>next.includes(v)))
    losses.push('Změna pořadí hodnot.')
  return losses
}

const fingerprint=(item,from,attribute,checkedAt)=>digest({id:item.id,revision:item.revision,from,attribute,checkedAt})

// Only compare structured fields. The preview never carries attachments, internal proof or an edited item.
export function previewConversion(db,who,map,inScope,b){
  const row=map.get(b.id)
  check(row&&!row.archived&&inScope(row.data),403)
  const item=row.data
  check(b.revision===item.revision,409)
  check(Object.keys(b).every(k=>['id','revision','attribute','from','checkedAt'].includes(k)))
  const {before,losses}=compareConversion(map,item,b)
  const {attribute,from,checkedAt}=b
  const stamp=randomUUID()
  db.run('INSERT OR REPLACE INTO field_previews VALUES(?,?,?,?)',who.username,stamp,
    fingerprint(item,from,attribute,checkedAt),Date.now()+15*60_000)
  db.audit(who.username,'definition:preview',item.id,from+' → '+attribute.definition.id)
  return {stamp,before,after:attribute,losses}
}

export function compareConversion(map,item,{attribute,from,checkedAt}){
  const before=item.attributes?.find(a=>a.definition.id===from)
  check(before&&object(attribute)&&!item.attributes.some(a=>a.definition.id===attribute.definition?.id))
  check(Date.parse(item.checkedAt)<=Date.parse(checkedAt)&&Date.parse(checkedAt)<=Date.now()&&
    Date.parse(before.checkedAt)<=Date.parse(attribute.checkedAt),422,'Kontrola nesmí předcházet dosavadnímu ověření.')
  const attributes=item.attributes.map(a=>a===before?attribute:a)
  validateDefinedFields({...item,attributes,checkedAt},map.definitions,area(item,map))
  return {before,attributes,losses:changes(before,attribute)}
}

// Replacing one field cannot silently change a grade, another fact, or any of the rights.
export function consumeConversion(db,who,old,item,confirmation){
  const source=old?.data.attributes||[]
  const next=item.attributes||[]
  const removed=source.filter(a=>!next.some(b=>a.definition.id===b.definition.id))
  const added=next.filter(a=>!source.some(b=>a.definition.id===b.definition.id))
  if(!removed.length||!added.length){
    check(confirmation===undefined)
    return
  }
  check(!old.archived&&removed.length===1&&added.length===1&&confirmation?.confirmed===true,422,
    'Převádějte vždy jedno pole přes náhled s výslovným potvrzením.')
  const [before]=removed,[after]=added
  const expected={...old.data,checkedAt:item.checkedAt,proof:item.proof,
    attributes:source.map(a=>a===before?after:a)}
  check(isDeepStrictEqual(expected,item),422,'Ostatní změny uložte samostatným návrhem.')
  const from=before.definition.id,to=after.definition.id
  const pending=db.one('SELECT * FROM field_previews WHERE username=?',who.username)
  check(pending&&pending.stamp===confirmation.stamp&&pending.expires>Date.now()&&
    pending.fingerprint===fingerprint(item,from,after,item.checkedAt),409,'Opakujte náhled přesné verze převodu.')
  const losses=changes(before,after)
  check(!losses.length||text(confirmation.resolution,500),422,'Uveďte, jak jste ověřili význam a vyřešili ztráty.')
  db.run('DELETE FROM field_previews WHERE username=?',who.username)
  db.audit(who.username,'definition:convert',item.id,from+' → '+to+' · v'+item.revision)
  return {from,to,losses,resolution:losses.length?confirmation.resolution:''}
}
