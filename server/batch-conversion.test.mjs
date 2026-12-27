// Isolated synthetic test data only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {scenario,preview,commit,scope,entry,confirm} from '../tests/batch-conversion-fixture.mjs'
import {grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {openDB} from './db.mjs'
import {loadGuide,merge,verifyOffline} from '../mobile/offline.mjs'

const pending=async a=>(await a('/state')).drafts.filter(d=>d.status==='draft')
test('only owner can compare scoped non-scale fields, duplicates and incompatible rows need explicit repair',async t=>{
  const {a,staff,proposal,version}=await scenario(t)
  const editor=(await staff('local','editor','a')).call
  await editor(preview,scope,403)
  await editor(commit,{},403)
  for(const bad of [{to:'levels'},{from:'levels'},{from:'prior',to:'prior'},{areaId:undefined},
    {ids:['c','c']},{ids:[]},{to:'grade'},{from:'restrictions'},{ids:Array(101).fill('c')}]){
    await a(preview,{...scope,...bad},422)
  }
  await a(preview,{...scope,ids:['z']},403)
  const start=await a(preview,scope)
  assert.equal(start.version,version)
  assert.deepEqual(start.rows.map(x=>x.id),['c','d','e'])
  assert.deepEqual(start.rows[0].before.value,['T-first','T-second'])
  assert.equal(start.rows[0].after,undefined)
  assert.match(start.rows[2].conflict,/cílov/i)
  assert.ok(!JSON.stringify(start).includes(grant.evidence))
  const selection=await a(preview,{from:'prior',to:'next',ids:['d']})
  assert.deepEqual(selection.rows.map(r=>r.id),['d'])
  const repair=await a(preview,{...proposal,entries:[entry('c'),entry('d','T-second')]})
  assert.equal(repair.rows[0].after.value,'T-first')
  assert.ok(repair.rows[1].conflict)
  assert.ok(repair.rows[0].losses.some(s=>s.includes('T-second')))
  assert.ok(repair.rows[0].losses.some(s=>s.includes('filtr')))
  assert.ok(!JSON.stringify(repair).includes(grant.evidence))
  assert.deepEqual(await pending(a),[])
})

test('the exact selection creates only fresh drafts, replays are inert and D05 blocks obsolete approvals',async t=>{
  const {a,b,get,put,records,proposal,version}=await scenario(t)
  const {stamp}=await a(preview,proposal)
  const body=confirm(proposal,stamp,['c','d'])
  await b(commit,body,409)
  for(const bad of [{confirmed:false},{reason:''},{selected:[]},{selected:[{id:'c'},{id:'d'}]},
    {selected:[body.selected[0],body.selected[0]]},{selected:[body.selected[0],{id:'e',resolution:'x'}]}]){
    await a(commit,{...body,...bad},422)
  }
  await a(commit,{...body,proposal:{...proposal,entries:[entry('c'),entry('d')]}},409)
  await a(commit,{...body,proposal:{...proposal,entries:[entry('c'),{...entry('d','T-other'),proof:'another'}]}},409)
  assert.deepEqual(await pending(a),[])
  const result=await a(commit,body)
  assert.equal(result.ids.length,2)
  assert.deepEqual(await a(commit,body),result)
  await a(commit,{...body,reason:'changed'},409)
  assert.equal((await get('/sync')).version,version)
  const staged=await pending(a)
  assert.equal(staged.length,2)
  const first=staged.find(d=>d.id===result.ids[0])
  assert.equal(first.author,'writer')
  assert.equal(first.conversion.batchId,stamp)
  assert.equal(first.conversion.resolution,'T-reviewed')
  assert.deepEqual(first.item.attributes[1],records[3].attributes[1])
  assert.deepEqual({...first.item,attributes:first.before.attributes},first.before)
  const {audit}=await a('/state')
  assert.equal(audit.filter(x=>x.action==='definition:batch').length,1)
  assert.equal(audit.filter(x=>x.action==='definition:convert'&&x.reason.includes(stamp)).length,2)
  assert.ok(!JSON.stringify(audit).includes(grant.evidence))
  const path='/drafts/'+first.id+'/'
  await a(path+'publish',{},409)
  await a(path+'submit',{})
  await a(path+'approve',{},403)
  await b(path+'approve',{})
  await b(path+'publish',{},422)
  assert.equal((await get('/items/c')).revision,1)
  put([...records,first.item])
  await b(path+'publish',{})
  const delta=await get('/sync?lite=1')
  await verifyOffline(merge(loadGuide(),delta),delta.offline)
  assert.equal(delta.offline.sync.items.find(r=>r.id==='c').attributes[0].definition.id,'next')
  assert.equal((await get('/items/d')).revision,1)
  assert.doesNotMatch(JSON.stringify(delta),/T-reviewed|T-reason|evidence-01/)
})

test('zero is preserved explicitly, units never convert implicitly and unapproved edits cannot enter a draft',async t=>{
  const {a,proposal}=await scenario(t)
  const change={...proposal,from:'metres',to:'centimetres',ids:['c','d'],entries:[entry('c',0),entry('d',500)]}
  for(const field of ['grade','restrictions','rights','photos','attributes','journal','verifiedAt']){
    await a(preview,{...change,entries:[{...entry('c',0),[field]:'x'}]},422)
  }
  for(const patch of [{value:null},{value:''},{value:-1},{verified:false},{source:'x'},{proof:''},{checkedAt:'2000-01-01T00:00:00Z'}]){
    const p=await a(preview,{...change,entries:[{...entry('c',0),...patch},entry('d',500)]})
    assert.ok(p.rows.find(r=>r.id==='c').conflict)
  }
  const p=await a(preview,change)
  assert.equal(p.rows[0].after.value,0)
  assert.ok(p.rows.every(r=>r.losses.some(s=>s.includes('jednotky'))))
  const body=confirm(change,p.stamp,['c'])
  await a(commit,{...body,selected:[{id:'c',resolution:''}]},422)
  await a(commit,body)
  const rows=await pending(a)
  assert.equal(rows.length,1)
  assert.equal(rows[0].item.attributes[1].value,0)
  assert.equal(rows[0].item.attributes[1].definition.unit,'cm')
  assert.equal(rows[0].item.grade,rows[0].before.grade)
})

test('stale preview, competing revision, changed target, expired stamp and withdrawn release leave no partial writes',async t=>{
  const {a,dbPath,put,proposal,define,alternate}=await scenario(t)
  const stage=async p=>confirm(p,(await a(preview,p)).stamp,['c','d'])
  const prior=await stage(proposal)
  const latest=await stage(proposal)
  await a(commit,prior,409)
  const db=openDB(dbPath)
  try{db.run('UPDATE conversion_batches SET expires=0 WHERE stamp=?',latest.stamp)}finally{db.close()}
  await a(commit,latest,409)
  const metric=await stage({...proposal,from:'metres',to:'centimetres',entries:[entry('c',0),entry('d',500)]})
  await define({...alternate,revision:2,label:'T-updated'},1)
  await a(commit,metric,409)
  const first=await stage(proposal)
  const other=await createConcurrentDraft()
  async function createConcurrentDraft(){
    const row=(await a('/state')).items.find(r=>r.id==='d')
    return a('/drafts',{item:{...row,name:'test-other'},reason:'test'})
  }
  await a(commit,first,409)
  assert.deepEqual((await pending(a)).map(d=>d.id),[other.id])
  await a('/drafts/'+other.id,{},200,'DELETE')
  const final=await stage(proposal)
  put([])
  await a(commit,final,403)
  assert.deepEqual(await pending(a),[])
})
