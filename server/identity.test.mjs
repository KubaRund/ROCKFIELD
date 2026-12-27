// Isolated test accounts, a public RFC interoperability vector and transient credentials only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {setup} from './fixtures.mjs'
import {openDB} from './db.mjs'
import {issueOtp} from './manage.mjs'
import {createRequire} from 'node:module'

test('RFC 6238 30-second steps and six-digit display agree with the reference',async()=>{
  const {codeFor,base32}=await import('./factor.mjs')
  const bytes=Buffer.from('12345678901234567890')
  assert.equal(codeFor(bytes,59000),'287082')
  assert.equal(codeFor(bytes,1111111109000),'081804')
  assert.equal(base32(Buffer.from('foobar')),'MZXW6YTBOI')
})

test('activating a factor revokes all sessions and requires a fresh step for every use',async t=>{
  const {staff,client,dbPath}=await setup(t,null)
  const {call,password}=await staff('second_factor')
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const {enroll,codeFor}=await import('./factor.mjs')
  const db=openDB(dbPath)
  try{
  const seed=randomBytes(20)
  const time=Date.now()-60000
  assert.throws(()=>db.tx(()=>enroll(db,'second_factor','',seed,codeFor(seed,time),time)))
  db.tx(()=>enroll(db,'second_factor',password,seed,codeFor(seed,time),time))
  assert.throws(()=>issueOtp(dbPath,'second_factor'))
  assert.ok(!JSON.stringify(db.all('SELECT * FROM events')).includes(password))
  await call('/state',undefined,401)
  const auth={username:'second_factor',password,otp:codeFor(seed)}
  const login=client('','/admin')
  const {token}=await login('/login',auth)
  await login('/login',auth,401)
  const current=client(token,'/admin')
  assert.equal((await current('/security')).factor,'totp')
  assert.ok(!JSON.stringify(await current('/state')).includes(password))
  const {rotatePassword}=await import('./auth.mjs')
  const replacement=randomUUID()
  db.tx(()=>rotatePassword(db,'second_factor',password,replacement))
  db.tx(()=>assert.throws(()=>rotatePassword(db,'second_factor',password,randomUUID())))
  const {checkFactor}=await import('./factor.mjs')
  const later=Date.now()+90000
  db.tx(()=>checkFactor(db,'second_factor',replacement,codeFor(seed,later),later))
  }finally{db.close()}
})

test('self-service reads no session keys, revokes peers and rotates only the current staff password',async t=>{
  const {staff,client,user}=await setup(t,null)
  const {call,password,newOtp}=await staff('operator')
  const login=client('','/admin')
  const second=await login('/login',{username:'operator',password,otp:newOtp()})
  const peer=client(second.token,'/admin')
  const status=await call('/security')
  assert.equal(status.sessions,2)
  assert.deepEqual(Object.keys(status).sort(),['expiresAt','factor','sessions'])
  await (await user('reader')).call('/security',undefined,404)
  await call('/security/revoke',{password,otp:newOtp(),username:'different'},422)
  await call('/security/revoke',{password,otp:newOtp()})
  await peer('/state',undefined,401)
  assert.equal((await call('/security')).sessions,1)
  await call('/security/password',{password,otp:newOtp(),newPassword:'short'},422)
  const newPassword=randomUUID()
  await call('/security/password',{password,otp:newOtp(),newPassword})
  await call('/state',undefined,401)
  await login('/login',{username:'operator',password,otp:newOtp()},401)
  const refreshed=await login('/login',{username:'operator',password:newPassword,otp:newOtp()})
  const state=await client(refreshed.token,'/admin')('/state')
  assert.ok(state.audit.some(a=>a.action==='security:password'))
  assert.ok(![password,newPassword,refreshed.token].some(key=>JSON.stringify(state).includes(key)))
})

test('admin can revoke a peer and replace the password with a new code in the actual form',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {staff,base}=await setup(t,null)
  const {call,password,newOtp}=await staff('operator')
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(5000)
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  async function enter(pass){
    await p.getByLabel('Jméno správce').fill('operator')
    await p.getByLabel('Heslo',{exact:true}).fill(pass)
    await p.getByLabel('Jednorázový kód').fill(newOtp())
    await p.getByRole('button',{name:/Přihlásit se/}).click()
    await click('Zabezpečení')
  }
  await p.goto(base+'/admin/')
  await enter(password)
  await p.getByText('Aktivní relace · 2').waitFor()
  await p.getByLabel('Dosavadní heslo').fill(password)
  await p.getByLabel('Nový ověřovací kód').fill(newOtp())
  await click('Ukončit ostatní relace')
  await p.getByText('Aktivní relace · 1').waitFor()
  await call('/state',undefined,401)
  const replacement=randomUUID()
  await p.getByLabel('Dosavadní heslo').fill(password)
  await p.getByLabel('Nový ověřovací kód').fill(newOtp())
  await p.getByLabel('Nové heslo',{exact:true}).fill(replacement)
  await p.getByLabel('Zopakujte nové heslo').fill(replacement)
  await click('Změnit heslo a odhlásit')
  await enter(replacement)
  await p.getByText('Aktivní relace · 1').waitFor()
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0)
})
