import {isDeepStrictEqual} from 'node:util'
import {check,text} from './db.mjs'
import {checkAttributes,checkDefinition} from '../data-quality/catalog.mjs'

// A null latest version is a permanent tombstone. A retired ID cannot acquire a new meaning.
export function definitions(db){
  const latest=db.all('SELECT id,data FROM definitions JOIN (SELECT id,MAX(revision) AS revision FROM definitions GROUP BY id) USING(id,revision) ORDER BY id')
  return new Map(latest.map(x=>[x.id,JSON.parse(x.data)]))
}

export function changeDefinition(db,who,map,b){
  check(who.role==='owner',403)
  const {revision,reason,definition:d}=b
  const retire=b.retire===true
  const id=retire?b.id:d?.id
  check(text(reason,500)&&text(id,40)&&Number.isSafeInteger(revision))
  const old=map.definitions.get(id)
  check(old!==null&&(old?.revision??0)===revision,409)
  if(retire)check(old&&d===undefined,422)
  else {
    try{checkDefinition(d)}catch{check(false,422,'Zkontrolujte typ, jednotku, zdroj a jedinečné hodnoty číselníku.')}
    check(d.revision===revision+1&&(!old||old.type===d.type&&old.kind===d.kind),
      422,'Při změně typu nebo úrovně vytvořte nové ID.')
  }
  const uses=i=>i.scale===id||i.attributes?.some(a=>a.definition.id===id)
  const linked=[...map.values()].some(r=>!r.archived&&uses(r.data))||
    db.all('SELECT data FROM drafts').some(r=>{
      const draft=JSON.parse(r.data)
      return draft.status!=='published'&&uses(draft.item)
    })
  check(!linked,409,'Definici používá vydaná položka nebo návrh. Nejprve převeďte odkazy na nové ID.')
  db.run('INSERT INTO definitions VALUES(?,?,?)',id,revision+1,retire?null:JSON.stringify(d))
  db.audit(who.username,'definition:'+(retire?'retire':old?'edit':'create'),id,'v'+(revision+1)+' · '+reason)
  return {ok:true}
}

export function validateDefinedFields(item,defs){
  try{checkAttributes(item)}catch{check(false,422,'Zkontrolujte hodnotu, ověření, datum a shodnou citaci každého dalšího údaje.')}
  for(const a of item.attributes||[])check(isDeepStrictEqual(a.definition,defs?.get(a.definition.id)),
    422,'Neznámá nebo zastaralá definice pole.')
  if(!defs?.has(item.scale))return
  const d=defs.get(item.scale)
  check(d?.type==='scale'&&item.kind==='route'&&d.source===item.source&&
    d.choices.includes(item.grade)&&isDeepStrictEqual(d.choices,item.gradeOrder),
    422,'Stupeň, řazení a citace musí odpovídat číselníku stupnice.')
}
