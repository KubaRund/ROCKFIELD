import {isDeepStrictEqual} from 'node:util'
import {check,object,text} from './db.mjs'
import {activeRole,verify} from './auth.mjs'
import {area,records} from './catalog.mjs'

// A positive list. Structural IDs are necessary to retain the parent tree.
// New catalogue fields do not automatically become visible to restricted staff.
const groups={grade:['grade','scale','gradeOrder'],position:['lat','lon','visibility']}
const writable=['name','aliases','description','access','approach','descent','orientation','material',
  'grade','protection','surface','terrain','routeType','height','length','inclination','width','order','position']
const readable=[...writable,'source','checkedAt','changedAt','expiresAt','proof','verified','rights']
const structural=['id','kind','revision','parentId']
const keys=list=>list.flatMap(key=>Object.hasOwn(groups,key)?groups[key]:[key])
const mayWrite=role=>role==='editor'||role==='reviewer'
const mayReview=role=>role==='reviewer'||role==='publisher'
const empty=()=>({read:[],write:[],review:[]})
const only=(v,allowed)=>object(v)&&Object.keys(v).every(key=>allowed.includes(key))
const limits=(db,name)=>db.one('SELECT * FROM field_access WHERE username=?',name)

export function fieldPolicy(db,who){
  if(who.role==='owner')return null
  const row=limits(db,who.username)
  if(!row?.policy)return null
  // Changing role or moving to a different area never reuses a grant from another scope.
  if(row.role!==who.role||row.areaId!==who.areaId)return empty()
  return JSON.parse(row.policy)
}

export function requireFullAccess(db,who){
  check(!fieldPolicy(db,who),403)
}

export function setFieldAccess(db,who,b){
  check(who.role==='owner'&&who.username!==b.username,403)
  const {username,role,areaId,revision,reason}=b
  check(text(username,40)&&text(reason,500)&&Number.isSafeInteger(revision))
  const account=db.one('SELECT role,areaId FROM accounts WHERE username=?',username)
  check(account&&['editor','reviewer','publisher','moderator'].includes(account.role),403)
  const old=limits(db,username)
  check(role===account.role&&areaId===account.areaId&&revision===(old?.revision??0),409)
  const reset=b.reset===true
  let policy=null
  if(reset){
    check(old?.policy&&!['read','write','review'].some(k=>Object.hasOwn(b,k)),422)
  }else{
    policy=empty()
    for(const action of ['read','write','review']){
      const allowed=action==='read'?readable:action==='write'?mayWrite(role)?writable:[]:mayReview(role)?writable:[]
      const list=b[action]
      check(Array.isArray(list)&&list.length<=allowed.length&&new Set(list).size===list.length&&
        list.every(k=>allowed.includes(k)&&(action==='read'||policy.read.includes(k))),422,
        'Zvolte přípustná pole. Úprava i kontrola vyžadují právo čtení.')
      policy[action]=list
    }
    check(role!=='moderator'||!policy.read.includes('proof'))
  }
  verify(db,who.username,b,true)
  db.run('INSERT OR REPLACE INTO field_access VALUES(?,?,?,?,?)',username,role,areaId,revision+1,reset?null:JSON.stringify(policy))
  db.run('DELETE FROM sessions WHERE username=?',username)
  db.run('DELETE FROM field_previews WHERE username=?',username)
  db.run('UPDATE accounts SET otpHash=NULL,otpUntil=NULL WHERE username=?',username)
  db.audit(who.username,reset?'fields:reset':'fields:set',username,
    [role,areaId,'v'+(revision+1),JSON.stringify(policy),reason].join(' · '))
  return {ok:true}
}

function changes(before,item){
  if(!before||before.photos?.length||item.photos?.length)return []
  const fields=[...new Set([...Object.keys(before),...Object.keys(item)])].filter(k=>!isDeepStrictEqual(before[k],item[k]))
  // Never project a proposal which depends on hidden evidence, reparenting or a composite edit.
  return fields.every(k=>keys(writable).includes(k))?fields:[]
}
const intersects=(fields,permission)=>fields.filter(k=>keys(permission).includes(k))
const covers=(fields,permission)=>fields.length>0&&intersects(fields,permission).length===fields.length
function project(row,policy){
  const visible=[...structural,...keys(policy.read)]
  return Object.fromEntries(Object.entries(row).filter(([key])=>visible.includes(key)))
}
function draftView(d,who,policy,live){
  if(!live||live.revision!==d.item.revision||d.status==='published'||d.restore||d.conversion)return
  const changed=changes(d.before,d.item)
  if(!intersects(changed,policy.read).length)return
  const own=d.author===who.username
  const editable=own&&covers(changed,policy.write)&&mayWrite(who.role)
  const reviewable=!own&&d.status==='submitted'&&mayReview(who.role)?intersects(changed,policy.review):[]
  if(!editable&&!reviewable.length)return
  return {id:d.id,status:d.status,item:project(d.item,policy),before:project(d.before,policy),editable,reviewable}
}

export function filterFieldState(db,who,result){
  if(who.role==='owner'){
    result.fieldColumns={readable,writable,groups}
    result.fieldPolicies=db.all('SELECT * FROM field_access ORDER BY username').map(({policy,...r})=>
      ({...r,policy:JSON.parse(policy)}))
    return
  }
  const policy=fieldPolicy(db,who)
  if(!policy)return
  // Build a fresh response after all normal area, current-release and media filters.
  // Never forward task descriptions, audit data, free-form comments or future state properties.
  const {version,restricted,items,drafts}=result
  const live=new Map(items.map(item=>[item.id,item]))
  for(const key of Object.keys(result))delete result[key]
  Object.assign(result,{version,restricted,fieldPolicy:policy,fieldGroups:groups,capabilities:{},
    items:items.map(item=>project(item,policy)),
    drafts:drafts.map(d=>draftView(d,who,policy,live.get(d.item.id))).filter(Boolean),
    archived:[],audit:[],batches:[],definitions:[],tasks:[],users:[],reports:[]})
}

// Check the selected values again inside the publication transaction, even if an unrestricted
// owner is issuing a proposal prepared or reviewed before a permission change.
export function checkFieldParticipants(db,map,d,entry,reviewer){
  for(const [username,action] of [[d.author,'write'],[reviewer,'review']]){
    const account=db.one('SELECT role,areaId FROM accounts WHERE username=?',username)
    if(!account)continue
    const policy=fieldPolicy(db,{username,...account})
    if(!policy)continue
    check(activeRole(db,username)&&area(entry,map)===account.areaId&&
      covers(changes(d.before,entry),policy[action]),403)
  }
}

export function guardFieldRequest(db,who,method,path,b){
  const policy=fieldPolicy(db,who)
  if(!policy||path==='/state'&&method==='GET')return
  const map=records(db)
  const current=id=>{
    const row=map.get(id)
    check(row&&!row.archived&&area(row.data,map)===who.areaId,403)
    return row.data
  }
  if(path==='/drafts'&&method==='POST'){
    // A limited editor sends just the changed keys. Never infer deletions from redaction.
    check(mayWrite(who.role)&&only(b,['item','changes','reason'])&&only(b.item,['id','revision'])&&
      only(b.changes,keys(policy.write)),403)
    const previous=current(b.item.id)
    check(previous.revision===b.item.revision,409)
    const item={...previous,...b.changes}
    check(covers(changes(previous,item),policy.write),403)
    b.item=item
    return
  }
  const route=path.match(/^\/drafts\/([a-f0-9-]+)(?:\/(submit|approve))?$/)
  check(route,403)
  const raw=db.one('SELECT data FROM drafts WHERE id=?',route[1])
  check(raw,403)
  const draft=JSON.parse(raw.data)
  const view=draftView(draft,who,policy,current(draft.item.id))
  check(view,403)
  if(method==='POST'&&route[2]==='approve'){
    check(Array.isArray(b.fields)&&b.fields.length&&b.fields.every(k=>view.reviewable.includes(k)),403)
    return
  }
  check(view.editable&&(method==='POST'&&route[2]==='submit'||method==='DELETE'&&!route[2]),403)
}
