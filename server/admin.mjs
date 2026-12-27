import {randomUUID} from 'node:crypto'
import {check,text,object,now} from './db.mjs'
import {digest,verify,staffScope,activeRole} from './auth.mjs'
import {instant} from '../data-quality/time.mjs'
import {area,records,visible,validate,validId,version,recordChanges} from './catalog.mjs'
import {exportText,selection} from './review.mjs'
import {restore,reproof} from './restore.mjs'
import {changeDefinition,delegateDefinitions,definitionState,availableDefinitions} from './definitions.mjs'
import {previewConversion,consumeConversion} from './conversion.mjs'

const canEdit=['owner','editor','reviewer']
const canReview=['owner','reviewer','publisher']
const canPublish=['owner','publisher']
const canModerate=['owner','moderator']
const rows=(db,query)=>db.all(query).map(x=>JSON.parse(x.data))

export function administration(db,who,method,path,b,test) {
  const {username,role,areaId}=who
  const map=records(db)
  const owner=role==='owner'
  const inScope=it=>!!it&&(owner||area(it,map)===areaId)
  const audit=(action,id,reason='')=>db.audit(username,action,id,reason)
  const validReason=()=>check(text(b.reason,500),422,'Doplňte důvod')
  const requireRole=roles=>check(roles.includes(role),403)
  const post=method==='POST'
  const taskScope=task=>owner||(task.assignee===username&&inScope(map.get(task.itemId)?.data))
  const ok={ok:true}
  if(post&&(path==='/restore/preview'||path==='/restore')){
    requireRole(canEdit)
    return restore(db,who,map,inScope,b,path==='/restore/preview')
  }
  if(path==='/definitions'&&post)return changeDefinition(db,who,map,b)
  if(path==='/definitions/preview'&&post){
    requireRole(canEdit)
    return previewConversion(db,who,map,inScope,b)
  }
  if(path==='/definitions/delegate'&&post)return delegateDefinitions(db,who,map,b)
  if(path==='/definitions/for'&&post){
    const row=map.get(b.itemId)
    check(row&&!row.archived&&inScope(row.data)&&role!=='moderator',403)
    return {definitions:availableDefinitions(map,who,area(row.data,map),row.data.kind)}
  }
  if(path==='/export'&&post)return exportText(db,who,map,b)
  if(path==='/state'&&method==='GET') {
    const entries=[...map.values()].filter(r=>inScope(r.data))
    const restricted=role==='moderator'
    return {
      version:version(db),
      batches:owner?db.all('SELECT batch FROM imports ORDER BY rowid DESC').map(x=>x.batch):[],
      ...definitionState(db,who,map),
      tasks:rows(db,'SELECT data FROM tasks ORDER BY rowid DESC').filter(taskScope),
      items:entries.filter(r=>!r.archived).map(r=>restricted?visible(r.data,map):r.data),
      archived:restricted?[]:entries.filter(r=>r.archived).map(r=>r.data),
      drafts:restricted?[]:rows(db,'SELECT data FROM drafts ORDER BY rowid DESC').filter(d=>inScope(d.item)),
      reports:canModerate.includes(role)?rows(db,'SELECT data FROM reports ORDER BY rowid DESC')
        .filter(r=>inScope(map.get(r.itemId)?.data)):[],
      audit:owner?db.all('SELECT * FROM events ORDER BY id DESC'):[],
      users:owner?db.all("SELECT username,role,areaId,expiresAt FROM accounts LEFT JOIN role_limits USING(username) WHERE role!='user'"):[]
    }
  }
  const work=path.match(/^\/tasks(?:\/([a-f0-9-]+))?$/)
  if(post&&work){
    const taskId=work[1]||randomUUID()
    const old=work[1]&&db.one('SELECT data FROM tasks WHERE id=?',taskId)
    if(work[1])check(old,404)
    const previous=old&&JSON.parse(old.data)
    if(previous){
      check(taskScope(previous),403)
      check(b.revision===previous.revision,409)
      check(['open','waiting','done','closed'].includes(b.status))
      if(!owner)check(previous.status!=='closed'&&b.status!=='closed'&&
        Object.keys(b).every(k=>k==='revision'||k==='status'),403)
    }else check(owner,403)
    const {itemId,field,priority}=previous||b
    const target=map.get(itemId)
    check(target&&(!target.archived||previous&&owner&&b.status==='closed'),409)
    check(['restrictions','source','photos','access','protection','grade','rights','description'].includes(field))
    check(['urgent','normal'].includes(priority))
    const assignee=b.assignee??previous?.assignee
    const due=b.due??previous?.due
    if(owner)validReason()
    if(!previous||b.due!==undefined&&due!==previous.due){
      try{check(instant(due)>Date.now())}catch{check(false,422,'Zvolte budoucí termín v UTC.')}
    }
    check(typeof assignee==='string',422)
    if(assignee&&b.status!=='closed'){
      const user=db.one('SELECT role,areaId FROM accounts WHERE username=?',assignee)
      check(user&&activeRole(db,assignee)&&(user.role==='owner'||
        ['editor','reviewer','publisher','moderator'].includes(user.role)&&user.areaId===area(target.data,map)),403)
    }
    const status=previous?b.status:'open'
    const task={id:taskId,itemId,field,priority,due,status,assignee,
      reason:b.reason??previous.reason,revision:(previous?.revision??0)+1}
    db.run('INSERT OR REPLACE INTO tasks VALUES(?,?)',taskId,JSON.stringify(task))
    audit('task:'+status,taskId,[itemId,field,assignee,due,task.reason].join(' · '))
    return {...ok,taskId}
  }
  if(path==='/roles'&&post) {
    check(owner&&username!==b.username,403)
    validReason()
    check(text(b.username,40)&&db.one("SELECT 1 FROM accounts WHERE username=? AND role!='user'",b.username),404)
    staffScope(b.role,b.areaId??null)
    if(b.expiresAt!=null) {
      check(!['owner','disabled'].includes(b.role))
      try {check(instant(b.expiresAt)>Date.now())}catch{check(false,422,'Zvolte budoucí okamžik v UTC')}
    }
    if(!['disabled','owner'].includes(b.role))check(map.get(b.areaId)?.data.kind==='area')
    verify(db,username,b,true)
    db.run('UPDATE accounts SET role=?,areaId=?,otpHash=NULL,otpUntil=NULL WHERE username=?',
      b.role,b.role==='disabled'?null:b.areaId,b.username)
    db.run('DELETE FROM sessions WHERE username=?',b.username)
    for(const task of rows(db,'SELECT data FROM tasks')){
      if(task.status==='closed'||task.assignee!==b.username)continue
      task.assignee=''
      task.revision++
      db.run('UPDATE tasks SET data=? WHERE id=?',JSON.stringify(task),task.id)
      audit('task:unassigned',task.id,b.username)
    }
    db.run('DELETE FROM role_limits WHERE username=?',b.username)
    if(b.expiresAt)db.run('INSERT INTO role_limits VALUES(?,?)',b.username,b.expiresAt)
    audit('role:'+b.role,b.username,[b.reason,b.areaId,b.expiresAt].filter(Boolean).join(' · '))
    return ok
  }
  function draft(item) {
    requireRole(canEdit)
    check(object(item))
    const old=map.get(item.id)
    if(old)check(inScope(old.data),403)
    validate(item,map,test)
    check(inScope(item),403)
    const id=randomUUID()
    const conversion=consumeConversion(db,who,old,item,b.conversion)
    const d={id,item,before:old?.data??null,author:username,reason:b.reason,conversion,
      status:'draft',reviewer:null,comment:''}
    db.run('INSERT INTO drafts VALUES(?,?)',id,JSON.stringify(d))
    audit('draft',item.id,b.reason)
    return id
  }
  if(path==='/drafts'&&post) {
    requireRole(canEdit)
    validReason()
    return {...ok,id:draft(b.item)}
  }
  if(path==='/import'&&post) {
    check(owner,403)
    validReason()
    check(validId(b.batchId)&&b.confirmed===true&&Array.isArray(b.items)&&b.items.length>0&&b.items.length<=100)
    check(new Set(b.items.map(i=>i?.id)).size===b.items.length)
    const fingerprint=digest(JSON.stringify(b.items)).toString('hex')
    const previous=db.one('SELECT * FROM imports WHERE batch=?',b.batchId)
    if(previous) {
      check(previous.fingerprint===fingerprint,409)
      return {...ok,ids:JSON.parse(previous.ids)}
    }
    const ids=b.items.map(draft)
    db.run('INSERT INTO imports VALUES(?,?,?)',b.batchId,fingerprint,JSON.stringify(ids))
    audit('import',b.batchId,b.reason)
    return {...ok,ids}
  }
  const route=path.match(/^\/drafts\/([a-f0-9-]+)(?:\/(submit|approve|return|publish|reproof))?$/)
  if(route) {
    check(role!=='moderator',403)
    const [,id,action]=route
    const row=db.one('SELECT data FROM drafts WHERE id=?',id)
    check(row,404)
    const d=JSON.parse(row.data)
    check(inScope(d.item),403)
    if(!action&&method==='DELETE') {
      requireRole(canEdit)
      check(username===d.author&&['draft','returned'].includes(d.status),403)
      db.run('DELETE FROM drafts WHERE id=?',id)
      audit('discard',id)
      return ok
    }
    check(post,404)
    if(action!=='reproof')check(!d.restore?.pending,409,'Obnova vyžaduje nové doložení práv.')
    if(action==='reproof'){
      requireRole(canEdit)
      check(username===d.author,403)
      reproof(d,b,map,test)
    }else if(action==='submit') {
      requireRole(canEdit)
      check(username===d.author,403)
      check(d.status==='draft',409)
      validate(d.item,map,test)
      d.status='submitted'
    }else if(action==='approve'||action==='return') {
      requireRole(canReview)
      check(username!==d.author,403,'Autor nemůže kontrolovat vlastní návrh')
      check(d.status==='submitted',409)
      if(action==='return') {
        validReason()
        d.status='returned'
        d.comment=b.reason
      }else{
        validate(d.item,map,test)
        const chosen=selection(d,b.fields)
        validate(chosen.entry,map,test)
        d.approvedFields=chosen.fields
        d.status='approved'
      }
      d.reviewer=username
    }else if(action==='publish') {
      requireRole(canPublish)
      check(d.status==='approved'&&d.author!==d.reviewer,409)
      const reviewer=db.one('SELECT role,areaId FROM accounts WHERE username=?',d.reviewer)
      check(reviewer&&activeRole(db,d.reviewer)&&canReview.includes(reviewer.role)&&
        (reviewer.role==='owner'||reviewer.areaId===area(d.item,map)),403)
      validate(d.item,map,test)
      const {fields,entry}=selection(d,b.fields,true)
      validate(entry,map,test)
      d.publishedFields=fields
      const changed=[d.item.id]
      if(entry.kind==='route'&&d.before&&d.before.parentId!==entry.parentId){
        removeLines(db,map.get(d.before.parentId),new Set(changed),changed)
      }
      save(db,{...entry,revision:entry.revision+1})
      recordChanges(db,changed)
      d.status='published'
    }else check(false,404)
    db.run('UPDATE drafts SET data=? WHERE id=?',JSON.stringify(d),id)
    const selected=d.publishedFields||d.approvedFields
    audit(action,d.item.id,(d.comment||d.reason)+(selected?' · '+selected.join(', '):''))
    return ok
  }
  if(path==='/archive'&&post) {
    requireRole(canPublish)
    validReason()
    const row=map.get(b.id)
    check(row&&inScope(row.data),403)
    check(!row.archived&&row.data.revision===b.revision,409)
    const hidden=new Set([b.id])
    for(let i=0;i<3;i++)for(const r of map.values()){
      if(!r.archived&&hidden.has(r.data.parentId))hidden.add(r.data.id)
    }
    for(const id of hidden) {
      const item=map.get(id).data
      // Suspension invalidates previous drafts, proofs and image associations.
      const copy={...item,revision:item.revision+1,rights:{online:false,offline:false,print:false,share:false,export:false}}
      delete copy.photos
      delete copy.proof
      delete copy.verified
      save(db,copy,true)
    }
    const changed=[...hidden]
    if(row.data.kind==='route')removeLines(db,map.get(row.data.parentId),hidden,changed)
    recordChanges(db,changed)
    audit('archive',b.id,b.reason)
    return ok
  }
  const reportMatch=path.match(/^\/reports\/([a-f0-9-]+)$/)
  if(reportMatch&&post) {
    requireRole(canModerate)
    const row=db.one('SELECT data FROM reports WHERE id=?',reportMatch[1])
    check(row,403)
    const report=JSON.parse(row.data)
    check(inScope(map.get(report.itemId)?.data),403)
    const revision=report.revision??0
    check((b.revision??0)===revision,409)
    check(['new','assigned','waiting','forwarded','resolved','rejected'].includes(b.status))
    check(typeof b.comment==='string'&&b.comment.length<=2000&&(b.status!=='rejected'||text(b.comment)))
    const updated={...report,status:b.status,comment:b.comment,revision:revision+1,affectedBy:username,updatedAt:now()}
    db.run('UPDATE reports SET data=? WHERE id=?',JSON.stringify(updated),report.id)
    audit('moderate:'+b.status,report.id,report.status+' → '+b.status+' · '+updated.revision)
    return ok
  }
  check(false,404)
}

function save(db,item,archived=false) {
  db.run('INSERT OR REPLACE INTO items VALUES(?,?,?)',item.id,JSON.stringify(item),Number(archived))
}
function removeLines(db,rock,hidden,changed) {
  if(!rock||rock.archived)return
  let dirty=false
  for(const photo of rock.data.photos||[])photo.lines=(photo.lines||[]).filter(line=>{
    if(!hidden.has(line.routeId))return true
    dirty=true
    return false
  })
  if(dirty) {
    rock.data.revision++
    save(db,rock.data)
    changed.push(rock.data.id)
  }
}
