// Synthetic isolated fixtures. No real reporter, area or evidence.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed} from './fixtures.mjs'
import {openDB} from './db.mjs'

const observation={type:'report',itemId:'R',category:'safety',reason:'TEST-OBS',source:'TEST-SOURCE',unknownTime:true}
const correction={itemId:'R',type:'correction',field:'grade',value:'TEST',reason:'TEST-C',source:'TEST-SOURCE'}
const claim={revision:0,status:'assigned',comment:'INTERNAL'}
test('only assigned staff can moderate a case, only its author can see results or supply requested details',async t=>{
  const {user,staff,client}=await setup(t)
  const a=(await user('test_account')).call,c=(await user('different')).call
  const owner=(await staff('test_owner')).call,assigned=(await staff('assigned_mod','moderator','A')).call
  const other=(await staff('other_mod','moderator','A')).call,foreign=(await staff('foreign_mod','moderator','B')).call
  const editor=(await staff('test_editor','editor','A')).call
  const {id}=await a('/reports',observation)
  const path='/reports/'+id
  assert.deepEqual((await c('/reports')).reports,[])
  assert.equal((await a('/reports')).reports[0].status,'new')
  assert.deepEqual((await foreign('/state')).reports,[])
  assert.equal((await other('/state')).reports[0].reason,undefined)
  await foreign(path,claim,403)
  await editor(path,claim,403)
  await other(path,{...claim,assignee:'assigned_mod'},403)
  await owner(path,{...claim,assignee:'foreign_mod'},403)
  await owner(path,{...claim,assignee:'test_editor'},403)
  await owner(path,{...claim,assignee:'assigned_mod'})
  await other(path,{...claim,revision:1},403)
  assert.deepEqual((await other('/state')).reports,[])
  const [picked]=(await assigned('/state')).reports
  assert.equal(picked.priority,'urgent')
  assert.equal(picked.assignee,'assigned_mod')
  assert.equal(picked.reason,'TEST-OBS')
  assert.ok(!JSON.stringify(picked).includes('test_account'))
  await assigned(path,{...claim,revision:1,status:'waiting',reply:'TEST-QUESTION'})
  const result=(await a('/reports')).reports[0]
  assert.equal(result.reply,'TEST-QUESTION')
  assert.equal(result.status,'waiting')
  assert.doesNotMatch(JSON.stringify(result),/INTERNAL|assigned_mod|affectedBy|assignee/)
  const add=path+'/supplement'
  await c(add,{revision:2,message:'x'},403)
  await a(add,{revision:1,message:'x'},409)
  await a(add,{revision:2,message:'TEST-DETAILS'})
  await a(add,{revision:3,message:'x'},409)
  const [updated]=(await assigned('/state')).reports
  assert.equal(updated.status,'assigned')
  assert.equal(updated.supplements[0].message,'TEST-DETAILS')
  await assigned(path,{...claim,status:'rejected',revision:3},422)
  await assigned(path,{...claim,status:'rejected',revision:3,reply:'TEST-RESULT'})
  assert.equal((await a('/reports')).reports[0].reply,'TEST-RESULT')
  await assigned(path,{...claim,status:'forwarded',revision:4},409)
  await assigned(path,{...claim,status:'assigned',revision:4,reply:'TEST-REOPENED'})
  assert.equal((await a('/reports')).reports[0].status,'assigned')
  assert.equal((await client()('/sync')).version,1)
  assert.doesNotMatch(JSON.stringify((await owner('/state')).audit),/test_account|TEST-DETAILS|INTERNAL|TEST-RESULT/)
})

test('links preserve both originals, verified publication requires the exact subsequent published field',async t=>{
  const {user,staff}=await setup(t)
  const u=(await user('test_account')).call,owner=(await staff('writer')).call,review=(await staff('checker')).call
  await u('/reports',{...correction,basis:0},409)
  await u('/reports',{...correction,attachment:{src:'ignored'}},422)
  const first=await u('/reports',{...correction,basis:1})
  const second=await u('/reports',observation)
  const third=await u('/reports',{...observation,itemId:'X'})
  const path='/reports/'+first.id
  await owner(path,{...claim,relatedId:third.id},403)
  await owner(path,{...claim,relatedId:second.id})
  assert.equal((await owner('/state')).reports.find(r=>r.id===first.id).relatedId,second.id)
  assert.ok(!JSON.stringify((await u('/reports')).reports.find(r=>r.id===first.id)).includes(second.id))
  const {id}=await owner('/drafts',{item:{...seed[3],grade:correction.value},reason:'TEST'})
  const decision={...claim,status:'resolved',revision:1,publication:id,reply:'TEST-ACCEPT'}
  await owner(path,decision,409)
  const p='/drafts/'+id+'/'
  await owner(p+'submit',{})
  await review(p+'approve',{})
  await review(p+'publish',{})
  await owner(path,decision)
  const rows=(await u('/reports')).reports
  assert.equal(rows.length,3)
  assert.equal(rows.find(r=>r.id===first.id).publishedRevision,2)
  assert.equal(rows.find(r=>r.id===second.id).publishedRevision,undefined)
  assert.ok(!JSON.stringify(rows).includes(id))
})

test('old unowned reports are never linked by guess, account erasure removes only owned cases',async t=>{
  const {dbPath,user,staff}=await setup(t)
  const {call,password}=await user('test_account'),other=(await user('different')).call
  const owner=(await staff('writer')).call
  const {id}=await call('/reports',correction)
  const keep=await other('/reports',correction)
  const db=openDB(dbPath)
  try{
    db.run('INSERT INTO reports VALUES(?,?)','abc',JSON.stringify({...correction,id:'abc',status:'new'}))
  }finally{db.close()}
  assert.deepEqual((await call('/reports')).reports.map(r=>r.id),[id])
  await call('/account',{password},200,'DELETE')
  assert.deepEqual((await owner('/state')).reports.map(r=>r.id).sort(),[keep.id,'abc'].sort())
  assert.deepEqual((await (await user('test_account')).call('/reports')).reports,[])
})
