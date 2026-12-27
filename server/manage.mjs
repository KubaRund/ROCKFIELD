import {randomBytes,randomInt} from 'node:crypto'
import {openDB,check,defaultPath} from './db.mjs'
import {account,digest,staffScope} from './auth.mjs'
import {base32,enroll,hasFactor} from './factor.mjs'
import {hidden} from './prompt.mjs'

function local(path,fn) {
  const db=openDB(path)
  try {return db.tx(()=>fn(db))}
  finally {db.close()}
}
export function createStaff(path,username,role,areaId=null) {
  return local(path,db=>{
    staffScope(role,areaId)
    const password=randomBytes(18).toString('base64url')
    account(db,username,password,role,areaId)
    db.audit('console','create',username,role)
    return password
  })
}
export function issueOtp(path,username) {
  return local(path,db=>{
    check(!hasFactor(db,username),403,'Použijte ověřovací aplikaci.')
    const code=String(randomInt(1000000)).padStart(6,'0')
    const result=db.run("UPDATE accounts SET otpHash=?,otpUntil=? WHERE username=? AND role NOT IN ('user','disabled')",
      digest(username+code),Date.now()+120000,username)
    check(result.changes===1,404)
    db.audit('console','issue-code',username)
    return code
  })
}
if(import.meta.main) {
  const [, ,command,username,role,areaId]=process.argv
  try {
    if(command==='create') console.log(createStaff(defaultPath(),username,role,areaId))
    else if(command==='otp') console.log(issueOtp(defaultPath(),username))
    else if(command==='enroll'){
      const path=defaultPath()
      local(path,db=>check(!hasFactor(db,username)&&db.one("SELECT 1 FROM accounts WHERE username=? AND role NOT IN ('disabled','user')",username),409))
      const password=await hidden('Heslo správce')
      const key=randomBytes(20)
      try{
        process.stderr.write('Do ověřovací aplikace zadejte klíč pro ROCKFIELD, časový kód SHA1, 6 číslic, 30 sekund.\n'+base32(key)+'\n')
        const code=await hidden('Kód z aplikace pro potvrzení')
        local(path,db=>enroll(db,username,password,key,code))
        process.stderr.write('Zapnuto. Relace skončily. Pro přihlášení počkejte na další kód.\n')
      }finally{key.fill(0)}
    }else throw Error('create <jméno> <role> [oblast] | otp <jméno> | enroll <jméno>')
  }catch(e){console.error(e.message);process.exitCode=1}
}
