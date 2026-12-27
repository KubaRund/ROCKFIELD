import {randomUUID} from 'node:crypto'
import {statSync,readFileSync} from 'node:fs'
import {instant} from '../data-quality/time.mjs'
import {check,now,object,text} from './db.mjs'
import {digest} from './auth.mjs'

const maxAge=7*24*3600000
const hash=(w,h,rgb)=>digest(w+'x'+h+':'+rgb).toString('hex')
const validSize=x=>Number.isSafeInteger(x)&&x>=1&&x<=640
const subjectOf=(db,username)=>db.one('SELECT subject FROM report_subjects WHERE username=?',username)?.subject
function registry(db){
  try{
    const path=db.reportRegistry
    if(!path||statSync(path).size>2*1024*1024)return
    const rows=JSON.parse(readFileSync(path,'utf8'))
    if(Array.isArray(rows)&&rows.every(object))return rows
  }catch{ /* no grants */ }
}
export function photoOptions(db,username){
  db.run('INSERT OR IGNORE INTO report_subjects VALUES(?,?)',username,randomUUID())
  return {photos:!!registry(db),subject:subjectOf(db,username)}
}

export function authorizePhoto(db,username,{itemId,proof,sha256},preflight=false){
  const subject=subjectOf(db,username)
  const grants=registry(db)?.filter(g=>g.subject===subject&&g.itemId===itemId&&g.proof===proof)
  const g=grants?.length===1&&grants[0]
  let until
  if(g&&subject&&text(itemId,80)&&text(proof,120)&&typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256)&&
    g.sha256===sha256&&g.authentic===true&&g.approved===true&&g.privacyChecked===true&&
    g.purpose==='case-only'&&text(g.verifiedBy,80)&&![subject,username].includes(g.verifiedBy)){
    try{if(instant(g.from)<=Date.now())until=instant(g.until)}catch{ /* invalid grants fail closed */ }
  }
  check(until>Date.now(),403,'Chybí nezávislé schválení této fotografie pro daný případ.')
  if(preflight)check(!db.one('SELECT 1 FROM report_photo_uses WHERE subject=? AND reference=?',subject,digest(proof)),
    409,'Doklad byl již použit. Zkontrolujte svá hlášení.')
  return until
}

export function storePhoto(db,username,r,photo){
  check(object(photo)&&Object.keys(photo).every(k=>
    ['consent','original','privacyChecked','purpose','proof','width','height','rgb','sha256'].includes(k)))
  const {width,height,rgb,proof,sha256}=photo
  check(photo.purpose==='case-only'&&photo.consent===true&&photo.original===true&&photo.privacyChecked===true)
  // Opaque RGB triples only. There is no file parser, alpha channel, metadata
  // block or original file to recover or present to another decoder.
  check(validSize(width)&&validSize(height)&&typeof rgb==='string'&&rgb.length===4*width*height)
  const pixels=Buffer.from(rgb,'base64')
  check(pixels.length===3*width*height&&pixels.toString('base64')===rgb&&hash(width,height,rgb)===sha256)
  const until=authorizePhoto(db,username,{itemId:r.itemId,proof,sha256})
  check(db.run('INSERT OR IGNORE INTO report_photo_uses VALUES(?,?)',subjectOf(db,username),digest(proof)).changes,
    409,'Doklad byl již použit. Zkontrolujte svá hlášení.')
  const expires=Math.min(until,Date.now()+maxAge)
  db.run('INSERT INTO report_photos VALUES(?,?,?,?,?,?,?,NULL)',r.id,width,height,pixels,proof,expires,now())
  db.audit('system','report:photo-received',r.id,'case-only')
}

export function erasePhoto(db,id,actor,reason){
  const result=db.run('DELETE FROM report_photos WHERE id=?',id)
  if(result.changes)db.audit(actor,'report:photo-delete',id,reason)
}
export function purgeExpired(db){
  for(const {id} of db.all('SELECT id FROM report_photos WHERE expires<=?',Date.now()))
    erasePhoto(db,id,'system','expired')
}
export function photoInfo(db,id){
  const p=db.one('SELECT expires,reader FROM report_photos WHERE id=? AND expires>?',id,Date.now())
  return p?{hasPhoto:true,photoUntil:new Date(p.expires).toISOString(),photoAuthorized:!!p.reader}:{hasPhoto:false}
}
export function staffPhoto(db,who,r,b,method){
  check(r&&db.one('SELECT 1 FROM report_photos WHERE id=? AND expires>?',r.id,Date.now()),403)
  check(b.revision===(r.revision??0),409)
  if(method==='DELETE'){
    check(who.role==='owner'||r.assignee===who.username,403)
    check(['privacy','no-longer-needed'].includes(b.reason))
    erasePhoto(db,r.id,who.username,b.reason)
    return {ok:true}
  }
  check(method==='POST'&&r.assignee===who.username&&!['resolved','rejected'].includes(r.status),403)
  const p=db.one('SELECT width,height,pixels,proof,username FROM report_photos JOIN report_owners USING(id) WHERE id=? AND reader=? AND expires>?',
    r.id,who.username,Date.now())
  check(p,403)
  check(['verify-source','assess-safety'].includes(b.reason),422,'Zvolte důvod přístupu.')
  const {width,height,proof}=p
  const rgb=Buffer.from(p.pixels).toString('base64')
  check(validSize(width)&&validSize(height)&&p.pixels.length===3*width*height,403)
  authorizePhoto(db,p.username,{itemId:r.itemId,proof,sha256:hash(width,height,rgb)})
  db.audit(who.username,'report:photo-view',r.id,b.reason)
  return {width,height,rgb}
}
