import {isDeepStrictEqual} from 'node:util'
import {check,text} from './db.mjs'
import {verify,activeRole} from './auth.mjs'
import {checkAttributes,checkDefinition} from '../data-quality/catalog.mjs'

// A null latest version is a permanent tombstone. A retired ID cannot acquire a new meaning.
export function definitions(db){
  const latest=db.all('SELECT id,data FROM definitions JOIN (SELECT id,MAX(revision) AS revision FROM definitions GROUP BY id) USING(id,revision) ORDER BY id')
  return new Map(latest.map(x=>[x.id,JSON.parse(x.data)]))
}

const activeArea=(map,id)=>map.get(id)?.data.kind==='area'&&!map.get(id).archived
const eligible=role=>role==='editor'||role==='reviewer'
function manager(db,who,map){
  return who.role==='owner'||(eligible(who.role)&&activeArea(map,who.areaId)&&
    !!db.one('SELECT 1 FROM definition_delegates WHERE username=? AND areaId=?',who.username,who.areaId))
}

export function availableDefinitions(map,who,areaId=undefined,kind=undefined){
  if(who.role==='moderator')return []
  return [...map.definitions.values()].filter(d=>d&&(!kind||d.kind===kind)&&
    (!d.areaId||activeArea(map,d.areaId)&&(who.role==='owner'||d.areaId===who.areaId)&&
      (areaId===undefined||areaId===d.areaId)))
}

export function definitionState(db,who,map){
  return {definitions:availableDefinitions(map,who),definitionManager:manager(db,who,map),
    definitionDelegates:who.role==='owner'?db.all('SELECT username,areaId FROM definition_delegates ORDER BY username'):[]}
}

export function delegateDefinitions(db,who,map,b){
  check(who.role==='owner',403)
  const {username,areaId,enabled,reason}=b
  check(text(username,40)&&text(areaId,80)&&typeof enabled==='boolean'&&text(reason,500))
  const target=db.one('SELECT role,areaId FROM accounts WHERE username=?',username)
  check(target&&eligible(target.role)&&target.areaId===areaId,403)
  if(enabled)check(activeArea(map,areaId)&&activeRole(db,username),403)
  verify(db,who.username,b,true)
  const result=enabled?db.run('INSERT OR IGNORE INTO definition_delegates VALUES(?,?)',username,areaId):
    db.run('DELETE FROM definition_delegates WHERE username=? AND areaId=?',username,areaId)
  check(result.changes===1,409)
  db.audit(who.username,'definition:'+(enabled?'delegate':'revoke'),username,areaId+' · '+reason)
  return {ok:true}
}

export function changeDefinition(db,who,map,b){
  check(manager(db,who,map),403)
  const {revision,reason,definition:d}=b
  const retire=b.retire===true
  const id=retire?b.id:d?.id
  check(text(reason,500)&&text(id,40)&&Number.isSafeInteger(revision))
  const old=map.definitions.get(id)
  if(who.role!=='owner'){
    check(retire?old?.areaId===who.areaId:d?.areaId===who.areaId,403)
    if(old)check(old.areaId===who.areaId,403)
  }
  check(old!==null&&(old?.revision??0)===revision,409)
  if(retire)check(old&&d===undefined,422)
  else {
    try{checkDefinition(d)}catch{check(false,422,'Zkontrolujte typ, jednotku, zdroj a jedinečné hodnoty číselníku.')}
    check(!d.areaId||activeArea(map,d.areaId),422,'Vyberte vydanou oblast.')
    check(!old||old.areaId===d.areaId,422,'Pro jinou oblast vytvořte nové ID.')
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
  db.audit(who.username,'definition:'+(retire?'retire':old?'edit':'create'),id,
    ['v'+(revision+1),(old||d).areaId,reason].filter(Boolean).join(' · '))
  return {ok:true}
}

export function validateDefinedFields(item,defs,areaId){
  try{checkAttributes(item)}catch{check(false,422,'Zkontrolujte hodnotu, ověření, datum a shodnou citaci každého dalšího údaje.')}
  for(const {definition:d} of item.attributes||[])check((!d.areaId||d.areaId===areaId)&&isDeepStrictEqual(d,defs?.get(d.id)),
    422,'Definice je neplatná nebo patří do jiné oblasti.')
  if(!defs?.has(item.scale))return
  const d=defs.get(item.scale)
  check(d?.type==='scale'&&item.kind==='route'&&d.source===item.source&&
    d.choices.includes(item.grade)&&isDeepStrictEqual(d.choices,item.gradeOrder),
    422,'Stupeň, řazení a citace musí odpovídat číselníku stupnice.')
}
