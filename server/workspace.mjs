import {isDeepStrictEqual} from 'node:util'
import {ApiError,check,now,object,text} from './db.mjs'
import {area,records,validate,validId} from './catalog.mjs'
import {instant} from '../data-quality/time.mjs'

// A private text overlay, never a catalogue, a source of approvals or a media store.
// The owner/revision pair points to the underlying row. Photos stay at their origin.
function workingSet(db,username,live) {
  db.run(`CREATE TABLE IF NOT EXISTS owner_workspace (
    version INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL REFERENCES accounts(username) ON DELETE CASCADE,
    id TEXT NOT NULL, data TEXT NOT NULL, updatedAt TEXT NOT NULL, reason TEXT NOT NULL,
    UNIQUE(username,id)
  )`)
  // Each save creates a new unique version. Replacing the private copy or
  // discarding a draft removes just the corresponding link.
  db.run(`CREATE TABLE IF NOT EXISTS owner_promotions (
    version INTEGER PRIMARY KEY REFERENCES owner_workspace(version) ON DELETE CASCADE,
    draftId TEXT NOT NULL UNIQUE REFERENCES drafts(id) ON DELETE CASCADE
  )`)
  const result=new Map()
  for(const entry of db.all(`SELECT w.*,d.id AS draftId FROM owner_workspace w
      LEFT JOIN owner_promotions p ON p.version=w.version
      LEFT JOIN drafts d ON d.id=p.draftId
        AND json_extract(d.data,'$.author')=w.username
        AND json_extract(d.data,'$.item.id')=w.id
        AND json_extract(d.data,'$.status') IN ('draft','submitted','approved')
      WHERE w.username=? ORDER BY w.version`,username)){
    const item=JSON.parse(entry.data)
    const current=live.get(item.id)
    const {photos,...body}=current?.data||{}
    const published=!!current&&!current.archived&&
      isDeepStrictEqual(body,{...item,revision:item.revision+1})
    const stale=!!current?.archived||(!published&&(body.revision??0)!==item.revision)
    result.set(item.id,{item,version:entry.version,updatedAt:entry.updatedAt,
      baseRevision:item.revision,hasMedia:!!photos?.length,published,stale,
      ...(entry.draftId?{draftId:entry.draftId}:{})})
  }
  // An ID collision or withdrawal anywhere in a draft path invalidates the branch.
  for(const row of result.values()){
    let p=row.item.parentId
    for(let depth=0;p!=null&&depth<3;depth++){
      const saved=result.get(p)
      const current=live.get(p)
      if(saved?.stale||current?.archived||(!saved&&!current)){
        row.stale=true
        break
      }
      p=(saved?.item??current.data).parentId
    }
  }
  return result
}

// Include private descendants behind an intermediate published-only parent.
function dependants(id,saved,live){
  const rows=[]
  for(const row of saved.values()){
    let p=row.item.parentId
    for(let depth=1;p!=null&&depth<=3;depth++){
      if(p===id){rows.push({row,depth});break}
      p=(saved.get(p)?.item??live.get(p)?.data)?.parentId
    }
  }
  return rows.sort((a,b)=>a.depth-b.depth).map(x=>x.row)
}

// A local ID from a brand-new copy does not establish identity. Require the
// owner's exact first publication, including evidence, before following it.
function sameOrigin(db,username,copy,current){
  if(!current||current.archived||current.data.id!==copy.id||
      current.data.kind!==copy.kind||current.data.parentId!==copy.parentId)return false
  if(copy.revision>0)return current.data.revision>=copy.revision
  const first=db.one(`SELECT data FROM drafts WHERE json_extract(data,'$.status')='published'
    AND json_extract(data,'$.author')=? AND json_extract(data,'$.item.id')=?
    AND json_extract(data,'$.item.revision')=0`,username,copy.id)
  return !!first&&isDeepStrictEqual(JSON.parse(first.data).item,copy)
}

function reconciliation(db,username,row,saved,live){
  const {item}=row
  const current=live.get(item.id)
  if(!row.stale||item.kind==='route'||!current||current.archived||
      current.data.revision<=item.revision||!sameOrigin(db,username,item,current))return
  for(let p=item.parentId,depth=0;p!=null;depth++){
    const ancestor=live.get(p),local=saved.get(p)
    if(depth>=3||!ancestor||ancestor.archived||local?.stale||
       (local&&local.item.parentId!==ancestor.data.parentId))return
    p=ancestor.data.parentId
  }
  const children=dependants(item.id,saved,live)
  if(!children.length)return
  // Validate from parent to child on a throwaway map. Even an independently
  // stale child retains its own version and must be compared separately.
  const view=new Map(live)
  view.definitions=live.definitions
  for(const child of children){
    const old=live.get(child.item.id)
    const revision=old?.data.revision??0
    if(old?.archived||(revision!==child.item.revision&&!sameOrigin(db,username,child.item,old)))return
    const data={...child.item,revision}
    try{validate(data,view,false)}
    catch(error){if(error instanceof ApiError)return;throw error}
    view.set(data.id,{data,archived:false})
  }
  return current.data.revision
}

function verifyText(item) {
  const example=/\b(demo|synthetic|fixture)\b|syntetick|smyšlen/i
  check(![item.name,item.proof,item.source].some(value=>example.test(value)),422,'Ukázkové údaje sem nepatří.')
  check(['height','length','width'].every(key=>item[key]==null||item[key]>0),422,'Rozměry musí být kladné.')
  check(item.order==null||(Number.isSafeInteger(item.order)&&item.order>=0))
  check(item.inclination==null||Math.abs(item.inclination)<=180)
  check(item.lat==null||!!item.visibility,422,'Zvolte viditelnost bodu.')
  try{
    const checked=instant(item.checkedAt)
    if(item.changedAt!=null)check(instant(item.changedAt)<=checked)
    if(item.expiresAt!=null)check(instant(item.expiresAt)>Date.now())
  }catch{check(false,422,'Zkontrolujte data zdroje, ověření a platnosti.')}
}

// Called in the same transaction as the normal media, draft and release checks.
// Matching this private snapshot grants no approval or publication permission.
export function verifyWorkspaceDraft(db,who,b) {
  check(who.role==='owner',403)
  check(object(b?.item)&&validId(b.item.id)&&Number.isSafeInteger(b.workspaceVersion))
  check(text(b.reason,500),422,'Doplňte důvod změny.')
  const live=records(db)
  const saved=workingSet(db,who.username,live)
  const {photos,...body}=b.item
  const row=saved.get(body.id)
  check(row&&row.version===b.workspaceVersion&&!row.stale&&!row.published&&
    isDeepStrictEqual(row.item,body),409,'Pracovní kopie se změnila. Ověřte její aktuální znění.')
  check(isDeepStrictEqual(photos,live.get(body.id)?.data.photos)||
    ((photos===undefined||Array.isArray(photos)&&!photos.length)&&!row.hasMedia),422,
    'Pro návrh je nutné zachovat přesné znění původních médií.')
  check(body.expiresAt!=null,422,'Doplňte platnost ověření zdroje.')
  verifyText(body)
  let parent=body.parentId
  for(let depth=0;parent!=null;depth++){
    const ancestor=live.get(parent)
    check(depth<3&&ancestor&&!ancestor.archived&&(!saved.has(parent)||saved.get(parent).published),
      409,'Nejdříve vyřešte a vydejte změny nadřazených položek.')
    parent=ancestor.data.parentId
  }
  if(row.draftId)validate(b.item,live,false)
  return row.draftId
}

// The request transaction serializes concurrent retries and rolls back both
// the normal draft creation and the mapping if either operation fails.
export function linkWorkspaceDraft(db,version,draftId) {
  db.run(`INSERT INTO owner_promotions(version,draftId) VALUES(?,?)
    ON CONFLICT(version) DO UPDATE SET draftId=excluded.draftId`,version,draftId)
}

export function workspace(db,who,method,path,b) {
  check(who.role==='owner',403)
  const {username}=who
  const live=records(db)
  const saved=workingSet(db,username,live)
  if(method==='GET'&&path==='/workspace'){
    for(const row of saved.values()){
      const revision=reconciliation(db,username,row,saved,live)
      if(revision!==undefined)row.reconcileRevision=revision
    }
    return {items:[...saved.values()]}
  }
  const discard=path==='/workspace/remove'
  check(method==='POST'&&(path==='/workspace'||discard),404)
  const id=discard?b?.id:b?.item?.id
  check(object(b)&&validId(id)&&Number.isSafeInteger(b.version)&&b.version>=0)
  check(text(b.reason,500),422,'Doplňte důvod změny.')
  const previous=saved.get(id)
  const current=live.get(id)
  if(discard)check(previous,404)
  check((previous?.version??0)===b.version,409,'Pracovní kopie se změnila. Obnovte seznam a ověřte rozdíly.')

  if(discard){
    const reconcile=Object.hasOwn(b,'reconcileRevision')
    if(reconcile){
      check(Number.isSafeInteger(b.reconcileRevision)&&
        b.reconcileRevision===reconciliation(db,username,previous,saved,live),409,
        'Vydaná verze nebo návaznost položek se změnila. Obnovte seznam a porovnejte je znovu.')
    }else{
      check(!dependants(id,saved,live).length||(!previous.stale&&current&&!current.archived),409,
        'Nejprve porovnejte vydaného rodiče a vyřešte návaznost pracovních kopií.')
    }
    db.run('DELETE FROM owner_workspace WHERE username=? AND id=?',username,id)
    db.audit(username,reconcile?'workspace:reconcile':'workspace:remove','',String(previous.version))
    return {ok:true}
  }

  check(object(b.item)&&!previous?.stale&&!previous?.published&&!current?.archived,409,
    'Katalog se změnil. Před další úpravou porovnejte a odložte starou pracovní kopii.')
  const {photos,...item}=b.item
  if(photos!==undefined){
    check(isDeepStrictEqual(photos,current?.data.photos??[]),422,
      'Snímky ani zákresy zde nelze měnit. Použijte samostatnou kontrolu médií.')
  }
  check(!previous||previous.item.kind===item.kind,422,'Typ uložené položky nelze změnit.')
  check(!saved.get(item.parentId)?.stale,409,'Nejdříve vyřešte změnu nadřazené položky.')

  // Keep the catalogue base for the edited ID. Only substitute the owner's own
  // non-conflicting ancestors and never persist the resulting map.
  for(const [key,row] of saved){
    if(key!==id&&!row.stale&&!row.published)live.set(key,{data:row.item,archived:false})
  }
  validate(item,live,false)
  check(!previous||area(previous.item,live)===area(item,live),422,'Přesun mezi oblastmi vyžaduje samostatnou kontrolu.')
  verifyText(item)
  const data=JSON.stringify(item)
  check(Buffer.byteLength(data)<=1048576,413)
  const updatedAt=now()
  // A fresh sequence value also invalidates a tab opened before discard + recreation.
  const result=db.run('INSERT OR REPLACE INTO owner_workspace(username,id,data,updatedAt,reason) VALUES(?,?,?,?,?)',
    username,id,data,updatedAt,b.reason.trim())
  const version=Number(result.lastInsertRowid)
  // Shared audit records the operation, never private content, ID or reason.
  db.audit(username,'workspace:save','',String(version))
  return {ok:true,version,updatedAt}
}
