import {randomUUID} from 'node:crypto'
import {check,text,object,now} from './db.mjs'
import {verify} from './auth.mjs'
import {instant} from '../data-quality/time.mjs'

const readPolls=db=>db.all('SELECT data FROM polls').map(x=>JSON.parse(x.data))
const members=p=>[p.owner,...p.invitees]

const journalKeys=new Set(['id','note','type','routeId','date','tags'])
function journalEntry(row){
  if(!object(row)||!text(row.id,10000)||typeof row.note!=='string')return false
  if(Object.entries(row).some(([k,v])=>!journalKeys.has(k)||typeof v!=='string'||v.length>10000))return false
  if(row.type!==undefined&&!['Poznámka','Pokus','Přelez'].includes(row.type))return false
  if(!row.date)return true
  const date=new Date(row.date)
  return /^\d{4}-\d\d-\d\d$/.test(row.date)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===row.date
}

function savePoll(db,p) {
  p.votes=Object.fromEntries(Object.entries(p.votes).filter(([user])=>members(p).includes(user)))
  db.run('INSERT OR REPLACE INTO polls VALUES(?,?)',p.id,JSON.stringify(p))
}
function invite(db,names,owner) {
  check(Array.isArray(names)&&names.length<=50)
  for(const name of names)check(name!==owner && text(name,40) &&
    db.one("SELECT 1 FROM accounts WHERE username=? AND role='user'",name),422,'Neplatný pozvaný uživatel')
  return [...new Set(names)]
}
function polls(db,user,method,id,b) {
  if(!id&&method==='GET')return {polls:readPolls(db).filter(p=>members(p).includes(user))}
  if(!id&&method==='POST') {
    check(text(b.title,160)&&Array.isArray(b.options)&&b.options.length>=2&&b.options.length<=100&&
      b.options.every(x=>text(x,200))&&new Set(b.options).size===b.options.length)
    const p={id:randomUUID(),owner:user,title:b.title,options:b.options,votes:{},invitees:invite(db,b.invitees,user)}
    savePoll(db,p)
    return {id:p.id}
  }
  const row=db.one('SELECT data FROM polls WHERE id=?',id||'')
  check(row,403)
  const p=JSON.parse(row.data)
  check(members(p).includes(user),403)
  if(method==='DELETE'){
    check(user===p.owner,403)
    db.run('DELETE FROM polls WHERE id=?',id)
  }else{
    check(method==='PUT',404)
    if(b.invitees!==undefined) {
      check(user===p.owner,403)
      p.invitees=invite(db,b.invitees,user)
    }else{
      check(p.options.includes(b.vote))
      p.votes[user]=b.vote
    }
    savePoll(db,p)
  }
  return {ok:true}
}
export function personal(db,{username},method,path,b) {
  if(path==='/journal') {
    const current=db.one('SELECT version,entries FROM journals WHERE username=?',username)
    const version=current?.version??0
    const previous=JSON.parse(current?.entries??'[]')
    if(method==='GET')return {version,entries:previous}
    let entries
    if(method==='DELETE'){
      verify(db,username,b,false)
      check(Object.keys(b).every(k=>['password','ids','version'].includes(k)),422)
      if(Object.hasOwn(b,'version')||Object.hasOwn(b,'ids')){
        check(b.version===version,409)
        const ids=b.ids
        check(Array.isArray(ids)&&ids.length>0&&ids.length<=2000&&ids.every(id=>text(id,10000)),422)
        const selected=new Set(ids)
        entries=previous.filter(e=>!selected.has(e.id))
        check(selected.size===ids.length&&previous.length-entries.length===selected.size,422)
      }else entries=[] // v1 whole-journal deletion, explicitly authenticated
    }else {
      check(method==='PUT',404)
      check(b.version===version,409)
      entries=b.entries
      check(Array.isArray(entries)&&entries.length<=2000&&entries.every(journalEntry),422)
      const ids=new Set(entries.map(e=>e.id))
      check(ids.size===entries.length,422)
      check(previous.every(e=>ids.has(e.id)),403,'Pro výmaz použijte správu zápisů a znovu ověřte přihlášení.')
    }
    // A wipe advances the generation. Old clients cannot silently recreate deleted entries.
    db.run('INSERT OR REPLACE INTO journals VALUES(?,?,?)',username,version+1,JSON.stringify(entries))
    return {version:version+1,entries}
  }
  if(path==='/account'&&method==='DELETE') {
    verify(db,username,b,false)
    for(const p of readPolls(db)) {
      if(p.owner===username)db.run('DELETE FROM polls WHERE id=?',p.id)
      else if(p.invitees.includes(username)){
        p.invitees=p.invitees.filter(x=>x!==username)
        savePoll(db,p)
      }
    }
    db.run('DELETE FROM accounts WHERE username=?',username)
    return {ok:true}
  }
  if(path==='/reports'&&method==='POST') {
    const {itemId,type,field='',value='',reason,source,observedAt=''}=b
    check(text(itemId,80)&&['report','correction'].includes(type)&&text(reason)&&text(source))
    check(typeof field==='string'&&field.length<=80&&typeof value==='string'&&value.length<=2000)
    check(type!=='correction'||(text(field)&&text(value)))
    if(type==='report'||observedAt!==''){
      try{check(instant(observedAt)<=Date.now())}
      catch{check(false,422,'Zkontrolujte skutečný čas pozorování.')}
    }
    check(db.one('SELECT 1 FROM items WHERE id=? AND archived=0',itemId),404)
    const id=randomUUID()
    db.run('INSERT INTO reports VALUES(?,?)',id,JSON.stringify({id,itemId,type,field,value,reason,
      source,observedAt,createdAt:now(),status:'new',comment:''}))
    return {id}
  }
  if(/^\/polls(?:\/[a-f0-9-]+)?$/.test(path))return polls(db,username,method,path.split('/')[2],b)
  check(false,404)
}
