// Isolated temporary stores and synthetic identities for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {createServer as http} from 'node:http'
import {openDB} from '../server/db.mjs'
import {createStaff,issueOtp} from '../server/manage.mjs'
import {codeFor,hasFactor} from '../server/factor.mjs'
import {startAdmin} from './start-admin.mjs'

const tmp=t=>{
  const dir=mkdtempSync(join(tmpdir(),'rf-first-run-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return join(dir,'new store','test.sqlite')
}
async function stop(server){
  const closed=once(server,'close')
  server.close()
  await closed
}
function enrollment(username,password,code){
  const answers=[username,password,password]
  return {
    ask:async()=>answers.shift(),
    confirm:async key=>code?code(key):codeFor(key)
  }
}
function inspect(dbPath,fn){
  const db=openDB(dbPath)
  try{return fn(db)} finally {db.close()}
}

test('first account requires a confirmed authenticator, then reopens the existing store',async t=>{
  const dbPath=tmp(t)
  const username='test_owner',password=randomUUID()
  let key,url
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const start=await startAdmin({dbPath,port:0,...enrollment(username,password,k=>{
    key=Buffer.from(k)
    return codeFor(k)
  }),open:v=>{url=v}})
  try {
    assert.equal(url,'http://127.0.0.1:'+start.address().port+'/admin/')
    assert.equal((await fetch(url)).status,200)
    assert.throws(()=>issueOtp(dbPath,username))
    const signIn=()=>fetch(new URL('/api/v1/admin/login',url),{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({username,password,otp:codeFor(key)})})
    assert.equal((await signIn()).status,401)
    t.mock.timers.tick(30000)
    const result=await signIn()
    assert.equal(result.status,200)
    const identity=await result.json()
    assert.equal(identity.role,'owner')
    const state=await (await fetch(new URL('/api/v1/admin/state',url),{
      headers:{authorization:'Bearer '+identity.token}})).json()
    assert.deepEqual(state.items,[])
    assert.deepEqual(state.drafts,[])
    assert.equal(state.restricted,true)
    assert.equal(JSON.stringify(state).includes(password),false)
  } finally {await stop(start)}
  let reopened=false
  const next=await startAdmin({dbPath,port:0,ask:assert.fail,confirm:assert.fail,open:()=>{reopened=true}})
  try {
    assert.ok(reopened)
    inspect(dbPath,db=>{
      assert.equal(db.one('SELECT count(*) AS n FROM accounts').n,1)
      assert.ok(hasFactor(db,username))
    })
  } finally {await stop(next)}
})

test('interruption, mismatch and invalid confirmation leave no owner or console fallback',async t=>{
  const dbPath=tmp(t)
  for(const entry of [
    {ask:async()=>{throw Error('interrupted')},confirm:assert.fail},
    {ask:async()=>randomUUID(),confirm:assert.fail},
    enrollment('test_owner',randomUUID(),()=>'-')
  ]){
    await assert.rejects(startAdmin({dbPath,port:0,...entry,open:assert.fail}))
    inspect(dbPath,db=>{
      assert.equal(db.one('SELECT count(*) AS n FROM accounts').n,0)
      assert.equal(db.one('SELECT count(*) AS n FROM authenticators').n,0)
    })
  }
})

test('a different process owning the port never receives browser navigation or credentials',async t=>{
  const other=http((req,res)=>{res.end();assert.fail('wrong listener')})
  other.listen(0,'127.0.0.1')
  await once(other,'listening')
  try {
    await assert.rejects(startAdmin({dbPath:tmp(t),port:other.address().port,
      ask:assert.fail,confirm:assert.fail,open:assert.fail}),{code:'EADDRINUSE'})
  } finally {await stop(other)}
})

test('a console owner can enable TOTP without creating an account or changing the password',async t=>{
  const dbPath=tmp(t),username='test_owner'
  const password=createStaff(dbPath,username,'owner')
  const answers=[username,password]
  const server=await startAdmin({dbPath,port:0,ask:async()=>answers.shift(),
    confirm:async key=>codeFor(key),open:()=>{}})
  try {
    inspect(dbPath,db=>{
      assert.equal(db.one('SELECT count(*) AS n FROM accounts').n,1)
      assert.ok(hasFactor(db,username))
    })
  } finally {await stop(server)}
})

test('simultaneous setup cannot add a second owner',async t=>{
  const dbPath=tmp(t)
  const entry=enrollment('test_owner',randomUUID(),key=>{
    createStaff(dbPath,'other_owner','owner')
    return codeFor(key)
  })
  await assert.rejects(startAdmin({dbPath,port:0,...entry,open:assert.fail}))
  inspect(dbPath,db=>assert.deepEqual(db.all('SELECT username FROM accounts').map(r=>r.username),['other_owner']))
})
