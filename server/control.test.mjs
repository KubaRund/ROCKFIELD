// Synthetic test fixtures in the isolated SQLite test database only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed} from './fixtures.mjs'
import {openDB} from './db.mjs'

test('moderation checks the prior revision and records actor without exposing the reporter',async t=>{
  const {staff,user}=await setup(t)
  const {call}=await staff('checker','moderator','A')
  const reporter=await user('reporter')
  const {id}=await reporter.call('/reports',{itemId:'R',type:'report',reason:'test',source:'test',observedAt:new Date().toISOString()})
  const url='/reports/'+id
  const body={status:'assigned',comment:'one',revision:0}
  await call(url,body)
  await call(url,{...body,comment:'two'},409)
  await call(url,{status:'rejected',comment:'stale'},409)
  const [row]=(await call('/state')).reports
  assert.equal(row.revision,1)
  assert.equal(row.comment,'one')
  assert.equal(row.affectedBy,'checker')
  assert.ok(Date.parse(row.updatedAt)>=Date.parse(row.createdAt))
  assert.ok(!JSON.stringify(row).includes('reporter'))
  await call(url,{...body,revision:1,status:'resolved'})
  assert.equal((await call('/state')).reports[0].revision,2)
})

test('temporary role ends for active sessions, new logins and approval awaiting publication',async t=>{
  const {staff,client,dbPath}=await setup(t)
  const owner=await staff('owner')
  const reviewer=await staff('checker','reviewer','A')
  const body={username:'checker',role:'reviewer',areaId:'A',reason:'test',
    password:owner.password,otp:owner.newOtp()}
  for(const expiresAt of ['invalid','2000-01-01T00:00:00Z'])
    await owner.call('/roles',{...body,expiresAt},422)
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  await owner.call('/roles',{...body,expiresAt})
  assert.equal((await owner.call('/state')).users.find(x=>x.username==='checker').expiresAt,expiresAt)
  const login=(expected=200)=>client()('/admin/login',{username:'checker',
    password:reviewer.password,otp:reviewer.newOtp()},expected)
  const who=await login()
  assert.equal(who.expiresAt,expiresAt)
  const check=client(who.token,'/admin')
  const {id}=await owner.call('/drafts',{item:{...seed[3],length:11},reason:'test'})
  await owner.call('/drafts/'+id+'/submit',{})
  await check('/drafts/'+id+'/approve',{})
  const db=openDB(dbPath)
  try {
    db.run('UPDATE role_limits SET expiresAt=? WHERE username=?','2000-01-01T00:00:00Z','checker')
  }finally{db.close()}
  await check('/state',undefined,401)
  await login(401)
  await owner.call('/drafts/'+id+'/publish',{},403)
})
