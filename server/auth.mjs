import {randomBytes,createHash,timingSafeEqual,scryptSync} from 'node:crypto'
import {check} from './db.mjs'
import {hasFactor,checkFactor,rewrap} from './factor.mjs'

export const digest=value=>createHash('sha256').update(value).digest()
export const roles=['owner','editor','reviewer','publisher','moderator','disabled']
export function activeRole(db,username) {
  const limit=db.one('SELECT expiresAt FROM role_limits WHERE username=?',username)
  return !limit||Date.parse(limit.expiresAt)>Date.now()
}
export function staffScope(role,areaId) {
  check(roles.includes(role) && (role==='owner'? areaId===null :
    role==='disabled'||(typeof areaId==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(areaId))))
}
const validName=name=>typeof name==='string' && /^[a-zA-Z0-9_-]{3,40}$/.test(name) &&
  !Object.hasOwn(Object.prototype,name)
const validPass=password=>typeof password==='string' && password.length>=8 && password.length<=128
export function account(db,username,password,role='user',areaId=null) {
  check(validName(username)&&validPass(password),422,'Jméno 3–40 znaků A–Z, a–z, 0–9, _, -. Heslo 8–128 znaků.')
  check(!db.one('SELECT 1 FROM accounts WHERE username=?',username),409)
  const salt=randomBytes(16).toString('hex')
  db.run('INSERT INTO accounts(username,role,areaId,salt,hash) VALUES(?,?,?,?,?)',
    username,role,areaId,salt,scryptSync(password,salt,64))
}
export function verify(db,username,{password,otp},staff) {
  check(validName(username)&&validPass(password),401)
  const row=db.one('SELECT * FROM accounts WHERE username=?',username)
  const candidate=scryptSync(password,row?.salt||'empty',64)
  check(row && timingSafeEqual(row.hash,candidate) && row.role!=='disabled' &&
    (row.role!=='user')===staff&&activeRole(db,username),401)
  if(staff&&hasFactor(db,username))checkFactor(db,username,password,otp)
  else if(staff) {
    check(typeof otp==='string' && /^[0-9]{6}$/.test(otp) && row.otpUntil>Date.now() &&
      timingSafeEqual(digest(row.username+otp),row.otpHash),401)
    db.run('UPDATE accounts SET otpHash=NULL,otpUntil=NULL WHERE username=?',username)
  }
  const identity={username,role:row.role,areaId:row.areaId}
  if(staff)identity.expiresAt=db.one('SELECT expiresAt FROM role_limits WHERE username=?',username)?.expiresAt??null
  return identity
}
export function login(db,b,staff,register) {
  if(register)account(db,b.username,b.password)
  const who=verify(db,b.username,b,staff)
  const token=randomBytes(32).toString('hex')
  const time=Date.now()
  db.run('DELETE FROM sessions WHERE expires<? OR idle<?',time,time)
  db.run('INSERT INTO sessions VALUES(?,?,?,?)',digest(token),who.username,
    time+(staff?15:1440)*60000,time+(staff?8:168)*3600000)
  if(staff)db.audit(who.username,'login')
  return {...who,token}
}
export function rotatePassword(db,username,password,newPassword){
  check(validPass(newPassword)&&newPassword.length>=12&&password!==newPassword,422,'Zvolte jiné heslo o délce 12 až 128 znaků.')
  const row=db.one('SELECT salt,hash FROM accounts WHERE username=?',username)
  check(row&&timingSafeEqual(scryptSync(password,row.salt,64),row.hash),401)
  rewrap(db,username,password,newPassword)
  const salt=randomBytes(16).toString('hex')
  db.run('UPDATE accounts SET salt=?,hash=?,otpHash=NULL,otpUntil=NULL WHERE username=?',
    salt,scryptSync(newPassword,salt,64),username)
  db.run('DELETE FROM sessions WHERE username=?',username)
  db.audit(username,'security:password')
}
export function security(db,who,method,path,b){
  const user=who.username
  if(path==='/security'&&method==='GET'){
    const now=Date.now()
    const sessions=db.one('SELECT count(*) AS n FROM sessions WHERE username=? AND idle>? AND expires>?',user,now,now)
    return {factor:hasFactor(db,user)?'totp':'console',sessions:sessions.n,
      expiresAt:new Date(db.one('SELECT expires FROM sessions WHERE id=?',who.id).expires).toISOString()}
  }
  check(method==='POST'&&['/security/revoke','/security/password'].includes(path),404)
  const change=path==='/security/password'
  check(Object.keys(b).every(key=>key==='otp'||key==='password'||change&&key==='newPassword'))
  verify(db,user,b,true)
  if(change)rotatePassword(db,user,b.password,b.newPassword)
  else{
    const {changes}=db.run('DELETE FROM sessions WHERE username=? AND id<>?',user,who.id)
    db.audit(user,'security:revoke','',String(changes))
  }
  return {ok:true}
}
export function authorize(db,header,staff) {
  check(/^Bearer [a-f0-9]{64}$/.test(header),401)
  const id=digest(header.slice(7))
  const row=db.one(`SELECT a.username,a.role,a.areaId FROM sessions s JOIN accounts a ON a.username=s.username
    WHERE s.id=? AND s.idle>? AND s.expires>?`,id,Date.now(),Date.now())
  check(row && row.role!=='disabled'&&activeRole(db,row.username),401)
  check(staff===(row.role!=='user'),403)
  db.run('UPDATE sessions SET idle=? WHERE id=?',Date.now()+(staff?15:1440)*60000,id)
  return {...row,id}
}
