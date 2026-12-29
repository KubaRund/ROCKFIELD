import {createHmac,scryptSync,timingSafeEqual} from 'node:crypto'
import {check} from './db.mjs'
import {seal,unseal} from './sealed.mjs'

const context=user=>'ROCKFIELD-TOTP-v1/'+user
const step=time=>Math.floor(time/30000)
export function base32(bytes){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let out='',bits=0,current=0
  for(const byte of bytes){
    current=(current<<8)|byte
    bits+=8
    while(bits>=5){bits-=5;out+=alphabet[(current>>>bits)&31]}
  }
  if(bits)out+=alphabet[(current<<(5-bits))&31]
  return out
}

// RFC 6238, default interoperable SHA-1, 6 digits, period of 30 seconds.
export function codeFor(key,time=Date.now()){
  const counter=Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step(time)))
  const mac=createHmac('sha1',key).update(counter).digest()
  const truncated=mac.readUInt32BE(mac[19]&15)&0x7fffffff
  return String(truncated%1000000).padStart(6,'0')
}
function accept(key,otp,now,previous){
  check(typeof otp==='string'&&/^[0-9]{6}$/.test(otp),401)
  const match=timingSafeEqual(Buffer.from(codeFor(key,now)),Buffer.from(otp))
  check(match&&step(now)>previous,401)
}
export const hasFactor=(db,user)=>!!db.one('SELECT 1 FROM authenticators WHERE username=?',user)
export function preflightEnrollment(db,user,password){
  const row=db.one("SELECT salt,hash FROM accounts WHERE username=? AND role NOT IN ('user','disabled')",user)
  check(row&&timingSafeEqual(scryptSync(password,row.salt,64),row.hash),401)
  check(!hasFactor(db,user),409)
}
export function enroll(db,user,password,key,otp,now=Date.now()){
  preflightEnrollment(db,user,password)
  check(key.length===20,409)
  accept(key,otp,now,-1)
  db.run('INSERT INTO authenticators VALUES(?,?,?)',user,seal(key,password,context(user)),step(now))
  db.run('UPDATE accounts SET otpHash=NULL,otpUntil=NULL WHERE username=?',user)
  db.run('DELETE FROM sessions WHERE username=?',user)
  db.audit(user,'security:enroll')
}
function decrypt(row,user,password){
  try{return unseal(row.secret,password,context(user))}catch{check(false,401)}
}
export function checkFactor(db,user,password,otp,now=Date.now()){
  const row=db.one('SELECT * FROM authenticators WHERE username=?',user)
  check(row,401)
  const key=decrypt(row,user,password)
  try{
    accept(key,otp,now,row.used)
    check(db.run('UPDATE authenticators SET used=? WHERE username=? AND used<?',step(now),user,step(now)).changes,401)
  }finally{key.fill(0)}
}
export function rewrap(db,user,current,next){
  const row=db.one('SELECT secret FROM authenticators WHERE username=?',user)
  if(!row)return
  const key=decrypt(row,user,current)
  try{db.run('UPDATE authenticators SET secret=? WHERE username=?',seal(key,next,context(user)),user)}
  finally{key.fill(0)}
}
