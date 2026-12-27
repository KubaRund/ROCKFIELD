import {randomUUID} from 'node:crypto'
import {check,text,now} from './db.mjs'
import {area} from './catalog.mjs'
import {activeRole} from './auth.mjs'
import {instant} from '../data-quality/time.mjs'

const closed=status=>status==='resolved'||status==='rejected'
const only=(b,fields)=>check(Object.keys(b).every(key=>fields.includes(key)))
const get=(db,id)=>JSON.parse(db.one('SELECT data FROM reports WHERE id=?',id)?.data??'null')
const all=db=>db.all('SELECT data FROM reports ORDER BY rowid DESC').map(r=>JSON.parse(r.data))
const save=(db,r)=>db.run('UPDATE reports SET data=? WHERE id=?',JSON.stringify(r),r.id)
const matches=(r,b)=>check((b.revision??0)===(r.revision??0),409)
const allowed=(r,who)=>who.role==='owner'||!r.assignee||r.assignee===who.username

function submit(db,username,b){
  only(b,['itemId','type','field','value','reason','source','observedAt','unknownTime','category','basis'])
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
  return {id}
}

// Deliberate projection. Adding an internal field must never expose it to the reporter.
function receipt({id,itemId,type,field,value,reason,source,observedAt,category,basis,createdAt,status,
  revision,updatedAt,reply,supplements,publishedRevision}){
  return {id,itemId,type,field,value,reason,source,observedAt,category,basis,createdAt,status,
    revision,updatedAt,reply,supplements,publishedRevision}
}
export function personalReports(db,username,method,path,b){
  if(path==='/reports'&&method==='POST')return submit(db,username,b)
  if(path==='/reports'&&method==='GET'){
    const rows=db.all('SELECT data FROM reports JOIN report_owners USING(id) WHERE username=? ORDER BY reports.rowid DESC',username)
    return {reports:rows.map(row=>receipt(JSON.parse(row.data)))}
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
    db.run('DELETE FROM reports WHERE id=?',id)
    db.audit('system','report:erase',id)
  }
}
export function unassignReports(db,username,actor){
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
    return r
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
export function moderate(db,who,map,inScope,id,b){
  const r=get(db,id)
  const target=map.get(r?.itemId)
  check(r&&inScope(target?.data)&&allowed(r,who),403)
  matches(r,b)
  only(b,['revision','status','comment','reply','assignee','relatedId','publication'])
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
  if(r.assignee!==assignee)db.audit(who.username,'report:assignment',id,[assignee||'—',revision].join(' · '))
  Object.assign(r,{status:b.status,comment:b.comment,reply,assignee,revision,
    affectedBy:who.username,updatedAt:now(),publication:b.publication,publishedRevision:published})
  save(db,r)
  db.audit(who.username,'moderate:'+r.status,id,previous+' → '+r.status+' · '+revision)
  return {ok:true}
}
