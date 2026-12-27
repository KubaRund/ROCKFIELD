import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './fixtures.mjs'

// Isolated test accounts and text entries only.
test('journal rejects unexpected data, duplicate IDs and deletion through PUT',async t=>{
  const {user}=await setup(t,null)
  const {call}=await user('journal_test')
  const e={id:'a',routeId:'',note:'TEST',date:'',tags:'',type:'Poznámka'}
  for(const rows of [[{...e,photo:'not allowed'}],[{...e,extra:{}}],[e,e],[{...e,note:3}],
    [{...e,date:'2025-02-29'}],[{...e,type:'unknown'}],[{...e,id:''}],[{...e,tags:[]}]]){
    await call('/journal',{version:0,entries:rows},422,'PUT')
  }
  const result=await call('/journal',{version:0,entries:[e]},200,'PUT')
  await call('/journal',{version:1,entries:[]},403,'PUT')
  assert.deepEqual(await call('/journal'),result)
})

test('selective erasure needs the same owner, password, exact version and complete selection',async t=>{
  const {user}=await setup(t,null)
  const {call,password}=await user('erase_test')
  const e={id:'a',routeId:'',note:'TEST',date:'',tags:'',type:'Poznámka'}
  const saved=await call('/journal',{version:0,entries:[e,{...e,id:'b'}]},200,'PUT')
  const remove={password,ids:['b'],version:1}
  await call('/journal',{...remove,password:''},401,'DELETE')
  await call('/journal',{...remove,version:0},409,'DELETE')
  for(const ids of [[],['b','b'],['b','missing'],null,42]){
    await call('/journal',{...remove,ids},422,'DELETE')
  }
  await call('/journal',{password,version:1,wrong:['b']},422,'DELETE')
  assert.deepEqual(await call('/journal'),saved)
  const deleted=await call('/journal',remove,200,'DELETE')
  assert.deepEqual(deleted,{version:2,entries:[e]})
  await call('/journal',saved,409,'PUT')
  assert.deepEqual(await call('/journal'),deleted)
})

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
  for(const status of ['resolved','rejected','waiting','forwarded']){
    await mod('/reports/'+id,{revision:0,status,comment:'OK',reply:'TEST'},403)
  }
  await mod('/reports/'+id,{revision:0,status:'assigned',comment:'TEST',reply:'TEST'},403)
  assert.equal((await mod('/state')).reports[0].unclaimed,true)
  await mod('/reports/'+id,{revision:0,status:'assigned',comment:'TEST'})
  await mod('/reports/'+id,{revision:1,status:'resolved',comment:'OK'})
  const {reports}=await mod('/state')
  assert.equal(reports.length,1)
  assert.equal(reports[0].status,'resolved')
  assert.equal(reports[0].username,undefined)
  await mod('/drafts',{},403)
  assert.equal((await client()('/sync')).version,1)
})
