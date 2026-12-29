// Isolated temporary stores and synthetic identities for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {createServer as http} from 'node:http'
import {openDB} from '../server/db.mjs'
import {createStaff,issueOtp} from '../server/manage.mjs'
import {codeFor,hasFactor} from '../server/factor.mjs'
import {startAdmin,launchOptions,startupError} from './start-admin.mjs'

test('local launcher · validate RF_PORT, suppress browser and identify the conflicting port',()=>{
  assert.equal(launchOptions({}).port,8787)
  const config=launchOptions({RF_PORT:'8788',RF_NO_BROWSER:'1'})
  assert.equal(config.port,8788)
  assert.equal(config.browser,false)
  assert.equal(launchOptions({RF_NO_BROWSER:'0'}).browser,true)
  assert.equal(launchOptions({RF_PORT:'65535'}).port,65535)
  assert.equal(launchOptions({RF_PORT:'1024'}).port,1024)
  for(const RF_PORT of ['','0','1','1023','65536','123abc','8.5','-1',' 87','1e3','1:2']){
    assert.throws(()=>launchOptions({RF_PORT}),/RF_PORT/)
  }
  assert.match(startupError({code:'EADDRINUSE',port:8788}),/Port 8788/)
})

test('Windows launcher relies on PATH or the standard Node installation only',()=>{
  const launcher=readFileSync(new URL('../Spustit-spravu.cmd',import.meta.url),'utf8')
  assert.match(launcher,/\$PATH:N/i)
  assert.match(launcher,/%ProgramFiles%\\nodejs\\node.exe/i)
  assert.ok(!/%USERPROFILE%|\.cache/i.test(launcher))
})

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

test('local launcher opens an authenticated empty owner workspace without a catalogue or images',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1366,height:840}})
  page.setDefaultTimeout(15000)
  const dbPath=tmp(t)
  const username='test_launch',password=randomUUID()
  let secret,url
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const server=await startAdmin({dbPath,port:0,...enrollment(username,password,k=>{
    secret=Buffer.from(k)
    return codeFor(k)
  }),open:v=>{url=v}})
  try{
    assert.equal(new URL(url).pathname,'/admin/')
    t.mock.timers.tick(30000)
    const origin=new URL(url).origin
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
    await page.goto(url)
    await page.getByLabel('Jméno správce').fill(username)
    await page.getByLabel('Heslo').fill(password)
    await page.getByLabel('Jednorázový kód').fill(codeFor(secret))
    await page.getByRole('button',{name:'Přihlásit se'}).click()
    await page.getByRole('button',{name:'Založit oblast',exact:true}).click()
    await page.getByRole('heading',{name:'Pracovní katalog',exact:true}).waitFor()
    assert.equal(await page.getByLabel('Název',{exact:true}).inputValue(),'')
    assert.equal(await page.getByLabel('Veřejná citace').inputValue(),'')
    assert.equal(await page.locator('.tree button,img').count(),0)
    assert.equal(await page.getByLabel('Zobrazení',{exact:true}).isChecked(),false)
    const feed=await (await fetch(new URL('/api/v1/sync',url))).json()
    assert.deepEqual(feed.items,[])
    await page.getByRole('button',{name:'Odhlásit',exact:true}).click()
    await page.getByLabel('Jméno správce').waitFor()
  }finally{
    secret.fill(0)
    await stop(server)
  }
})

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
