import {randomUUID} from 'node:crypto'
import {check,text,now} from './db.mjs'
import {area} from './catalog.mjs'
import {activeRole} from './auth.mjs'
import {instant} from '../data-quality/time.mjs'
import {photoInfo,photoOptions,authorizePhoto,storePhoto,erasePhoto,purgeExpired,staffPhoto} from './report-photo.mjs'

const closed=status=>status==='resolved'||status==='rejected'
const only=(b,fields)=>check(Object.keys(b).every(key=>fields.includes(key)))
const get=(db,id)=>JSON.parse(db.one('SELECT data FROM reports WHERE id=?',id)?.data??'null')
const all=db=>db.all('SELECT data FROM reports ORDER BY rowid DESC').map(r=>JSON.parse(r.data))
const save=(db,r)=>db.run('UPDATE reports SET data=? WHERE id=?',JSON.stringify(r),r.id)
const matches=(r,b)=>check((b.revision??0)===(r.revision??0),409)
const allowed=(r,who)=>who.role==='owner'||!r.assignee||r.assignee===who.username

function submit(db,username,b){
  only(b,['itemId','type','field','value','reason','source','observedAt','unknownTime','category','basis','photo'])
  const {itemId,type,field='',value='',reason,source,observedAt='',category='other'}=b
  check(text(itemId,80)&&['report','correction'].includes(type)&&text(reason)&&text(source))
  check(['safety','access','conditions','other'].includes(category))
  check(typeof field==='string'&&field.length<=80&&typeof value==='string'&&value.length<=2000)
  check(type!=='correction'||(text(field)&&text(value)))
  if(observedAt!==''){
    try{check(!b.unknownTime&&instant(observedAt)<=Date.now())}
    catch{check(false,422,'Zkontrolujte skutečný čas pozorování.')}
  }else check(type==='correction'||b.unknownTime===true,422,'Vyplňte čas nebo potvrďte, že není znám.')
  const row=db.one('SELECT data FROM items WHERE id=? AND archived=0',itemId)
  check(row,404)
  const basis=JSON.parse(row.data).revision
  check(b.basis===undefined||b.basis===basis,409,'Obsah se změnil. Zkontrolujte aktuální záznam.')
  const id=randomUUID()
  const priority=category==='safety'||['restrictions','protection'].includes(field)?'urgent':'normal'
  const r={id,itemId,type,field,value,reason,source,observedAt,category,basis,priority,
    createdAt:now(),status:'new',revision:0,assignee:'',comment:'',reply:''}
  db.run('INSERT INTO reports VALUES(?,?)',id,JSON.stringify(r))
  db.run('INSERT INTO report_owners VALUES(?,?)',id,username)
  if(b.photo!==undefined)storePhoto(db,username,r,b.photo)
  return {id}
}

// Deliberate projection. Adding an internal field must never expose it to the reporter.
function receipt({id,itemId,type,field,value,reason,source,observedAt,category,basis,createdAt,status,
  revision,updatedAt,reply,supplements,publishedRevision}){
  return {id,itemId,type,field,value,reason,source,observedAt,category,basis,createdAt,status,
    revision,updatedAt,reply,supplements,publishedRevision}
}
export function personalReports(db,username,method,path,b){
  if(path==='/reports/options'&&method==='GET')return photoOptions(db,username)
  if(path==='/reports/photo-check'&&method==='POST'){
    only(b,['itemId','proof','sha256'])
    authorizePhoto(db,username,b,true)
    return {ok:true}
  }
  const remove=path.match(/^\/reports\/([a-f0-9-]+)\/photo$/)
  if(remove&&method==='DELETE'){
    check(db.one('SELECT 1 FROM report_owners WHERE id=? AND username=?',remove[1],username),403)
    erasePhoto(db,remove[1],'system','withdrawn')
    return {ok:true}
  }
  if(path==='/reports'&&method==='POST')return submit(db,username,b)
  if(path==='/reports'&&method==='GET'){
    const rows=db.all('SELECT data FROM reports JOIN report_owners USING(id) WHERE username=? ORDER BY reports.rowid DESC',username)
    purgeExpired(db)
    return {reports:rows.map(row=>{
      const r=receipt(JSON.parse(row.data))
      const {hasPhoto,photoUntil}=photoInfo(db,r.id)
      return {...r,hasPhoto,photoUntil}
    })}
  }
  const route=path.match(/^\/reports\/([a-f0-9-]+)\/supplement$/)
  check(route&&method==='POST',404)
  const id=route[1]
  check(db.one('SELECT 1 FROM report_owners WHERE id=? AND username=?',id,username),403)
  const r=get(db,id)
  matches(r,b)
  only(b,['message','revision'])
  check(r.status==='waiting',409)
  check(text(b.message)&&(r.supplements?.length??0)<20)
  const at=now()
  ;(r.supplements??=[]).push({message:b.message,at})
  r.status=r.assignee?'assigned':'new'
  r.updatedAt=at
  r.revision++
  save(db,r)
  db.audit('system','report:supplement',id,String(r.revision))
  return {ok:true}
}
export function removeReports(db,username){
  for(const {id} of db.all('SELECT id FROM report_owners WHERE username=?',username)){
    erasePhoto(db,id,'system','account')
    db.run('DELETE FROM reports WHERE id=?',id)
    db.audit('system','report:erase',id)
  }
}
export function unassignReports(db,username,actor){
  db.run('UPDATE report_photos SET reader=NULL WHERE reader=?',username)
  for(const r of all(db)){
    if(r.assignee!==username)continue
    r.assignee=''
    if(r.status==='assigned')r.status='new'
    r.revision=(r.revision??0)+1
    save(db,r)
    db.audit(actor,'report:unassign',r.id,String(r.revision))
  }
}

export function moderationQueue(db,who,map,inScope){
  const entries=all(db).filter(r=>inScope(map.get(r.itemId)?.data)&&allowed(r,who))
  const ids=new Set(entries.map(r=>r.id))
  return entries.map(r=>{
    if(who.role!=='owner'&&!r.assignee){
      const {id,itemId,type,status,category,priority,createdAt,revision}=r
      return {id,itemId,type,status,category,priority,createdAt,revision,unclaimed:true}
    }
    if(!ids.has(r.relatedId))delete r.relatedId
    return {...r,...photoInfo(db,r.id)}
  }).sort((a,b)=>Number(b.priority==='urgent')-Number(a.priority==='urgent'))
}

function publishedRevision(db,r,b,target){
  if(!b.publication)return
  check(text(b.publication,80)&&b.status==='resolved'&&r.type==='correction')
  const d=JSON.parse(db.one('SELECT data FROM drafts WHERE id=?',b.publication)?.data??'null')
  const current=target.data
  check(!target.archived&&d?.status==='published'&&d.item.id===r.itemId&&current.revision>r.basis&&
    d.item.revision+1===current.revision&&d.publishedFields?.includes(r.field)&&
    ['name','grade','scale','length','description','approach','descent','protection','access',
      'height','width','surface','material','orientation','inclination','terrain','routeType'].includes(r.field)&&
    current[r.field]!=null&&String(current[r.field])===r.value,409,'Chybí odpovídající vydaná změna.')
  return current.revision
}
export function moderate(db,who,map,inScope,id,b,photoMethod){
  const r=get(db,id)
  const target=map.get(r?.itemId)
  check(r&&inScope(target?.data)&&allowed(r,who),403)
  if(photoMethod)return staffPhoto(db,who,r,b,photoMethod)
  matches(r,b)
  only(b,['revision','status','comment','reply','assignee','relatedId','publication','allowPhoto'])
  if(who.role==='moderator'&&!r.assignee){
    // The unclaimed queue shows only metadata. Read the case after claiming
    // it and use the new revision for any response or decision.
    check(b.status==='assigned'&&!b.reply&&!b.relatedId&&!b.publication,403)
  }
  check(['new','assigned','waiting','forwarded','resolved','rejected'].includes(b.status))
  check(!closed(r.status)||['new','assigned'].includes(b.status),409,'Případ nejprve znovu otevřete.')
  const reply=b.reply??''
  check(text(b.comment)&&typeof reply==='string'&&reply.length<=2000)
  check(b.status!=='rejected'||text(reply),422,'Uveďte důvod zamítnutí i pro oznamovatele.')
  const assignee=b.assignee??(b.status==='new'?'':r.assignee||who.username)
  check(typeof assignee==='string'&&(b.status!=='assigned'||!!assignee))
  if(who.role!=='owner')check(assignee===who.username,403)
  if(assignee){
    const worker=db.one('SELECT role,areaId FROM accounts WHERE username=?',assignee)
    check(worker&&activeRole(db,assignee)&&(worker.role==='owner'||
      worker.role==='moderator'&&worker.areaId===area(target.data,map)),403)
  }
  if(b.relatedId!==undefined){
    check(typeof b.relatedId==='string')
    if(b.relatedId){
      const other=get(db,b.relatedId)
      check(other&&other.id!==id&&other.itemId===r.itemId&&allowed(other,who),403)
    }
    r.relatedId=b.relatedId
  }
  const published=publishedRevision(db,r,b,target)
  const previous=r.status
  const revision=(r.revision??0)+1
  if(b.allowPhoto!==undefined)check(who.role==='owner'&&typeof b.allowPhoto==='boolean',403)
  if(closed(b.status))erasePhoto(db,id,who.username,'closed')
  else if(r.assignee!==assignee||b.allowPhoto!==undefined){
    if(b.allowPhoto)check(assignee&&photoInfo(db,id).hasPhoto,409)
    const reader=b.allowPhoto?assignee:null
    if(db.run('UPDATE report_photos SET reader=? WHERE id=?',reader,id).changes)
      db.audit(who.username,'report:photo-permit',id,reader||'—')
  }
  if(r.assignee!==assignee)db.audit(who.username,'report:assignment',id,[assignee||'—',revision].join(' · '))
  Object.assign(r,{status:b.status,comment:b.comment,reply,assignee,revision,
    affectedBy:who.username,updatedAt:now(),publication:b.publication,publishedRevision:published})
  save(db,r)
  db.audit(who.username,'moderate:'+r.status,id,previous+' → '+r.status+' · '+revision)
  return {ok:true}
}
