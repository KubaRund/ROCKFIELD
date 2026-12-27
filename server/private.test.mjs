import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './fixtures.mjs'

test('user isolation and tombstones across sessions',async t=>{
  const {client,user,staff}=await setup(t)
  const alice=await user('alice'), bob=await user('bobby')
  const old=client((await client()('/login',{username:'alice',password:alice.password})).token)
  const data={version:0,entries:[{id:'one',note:'only mine'}]}
  const saved=await alice.call('/journal',data,200,'PUT')
  assert.equal(saved.version,1)
  assert.deepEqual((await old('/journal')).entries,data.entries)
  assert.equal((await bob.call('/journal')).entries.length,0)
  assert.ok(!JSON.stringify(await (await staff('owner')).call('/state')).includes('only mine'))
  await alice.call('/journal',{password:alice.password},200,'DELETE')
  await old('/journal',saved,409,'PUT')
  assert.deepEqual((await old('/journal')).entries,[])
  await alice.call('/account',{password:alice.password},200,'DELETE')
  await old('/journal',undefined,401)
})

test('voting invite, membership, revocation and private logout',async t=>{
  const {user}=await setup(t)
  const alice=(await user('alice')).call, bob=(await user('bobby')).call
  const {id}=await alice('/polls',{title:'plan',options:['x','y'],invitees:['bobby']})
  await bob('/polls/'+id,{vote:'y'},200,'PUT')
  assert.equal((await alice('/polls')).polls[0].votes.bobby,'y')
  await bob('/polls/'+id,{invitees:[]},403,'PUT')
  await alice('/polls/'+id,{invitees:[]},200,'PUT')
  assert.deepEqual((await bob('/polls')).polls,[])
  await bob('/polls/'+id,{vote:'y'},403,'PUT')
  await alice('/polls/'+id,undefined,200,'DELETE')
  await bob('/logout',{})
  await bob('/polls',undefined,401)
})

test('moderation cannot update catalogue or act outside assigned area',async t=>{
  const {staff,user,client}=await setup(t)
  const a=(await user('alice')).call
  const mod=(await staff('moderator','moderator','A')).call
  const report={itemId:'R',type:'report',field:'',value:'',reason:'DEMO',source:'DEMO',observedAt:new Date().toISOString()}
  await a('/reports',{...report,observedAt:''},422)
  await a('/reports',{...report,observedAt:new Date(Date.now()+3600000).toISOString()},422)
  const {id}=await a('/reports',report)
  const other=await a('/reports',{...report,itemId:'X'})
  await mod('/reports/'+other.id,{status:'assigned',comment:'x'},403)
  await mod('/reports/'+id,{status:'resolved',comment:'OK'})
  const {reports}=await mod('/state')
  assert.equal(reports.length,1)
  assert.equal(reports[0].status,'resolved')
  assert.equal(reports[0].username,undefined)
  await mod('/drafts',{},403)
  assert.equal((await client()('/sync')).version,1)
})
