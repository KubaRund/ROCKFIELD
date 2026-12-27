import {randomBytes,randomInt} from 'node:crypto'
import {openDB,check,defaultPath} from './db.mjs'
import {account,digest,staffScope} from './auth.mjs'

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
    else throw Error('create <jméno> <role> [oblast] | otp <jméno>')
  }catch(e){console.error(e.message);process.exitCode=1}
}
