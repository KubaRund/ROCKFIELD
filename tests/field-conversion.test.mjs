// SYNTHETIC ISOLATED TEST ONLY. No actual accounts, catalogue, evidence or sources.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'
import {items,at,citation,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'
import {loadGuide,merge,verifyOffline} from '../mobile/offline.mjs'

const reason='test'
const original={id:'prior',label:'T-old',kind:'route',type:'multi',choices:['T-first','T-second'],filter:true,revision:1}
const local={id:'next',label:'T-new',kind:'route',areaId:'a',type:'choice',choices:['T-first','T-other'],filter:true,revision:1}
const attr=(definition,value)=>({definition,value,source:citation,checkedAt:at,verified:true})
const next=attr(local,'T-first')
const payload={id:'c',revision:1,from:'prior',attribute:next,checkedAt:at}

async function scenario(t,{create=true}={}){
  const dir=mkdtempSync(join(tmpdir(),'rf-fields4-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const owner=await staff('writer'),a=owner.call,b=(await staff('checker')).call
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt,proof:grant.evidence}))
  records[3].attributes=[attr(original,original.choices)]
  const approvals=rows=>rows.map(row=>({...grant,id:row.id,until:expiresAt,reviewer:'checker',
    sha256:digest(reviewPayload(row,rows))}))
  const put=rows=>writeFileSync(registry,JSON.stringify(approvals(rows)))
  put(records)
  await a('/definitions',{definition:original,revision:0,reason})
  for(const item of records){
    const {id}=await a('/drafts',{item,reason})
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    await b(path+'publish',{})
  }
  if(create)await a('/definitions',{definition:local,revision:0,reason})
  const item={...records[3],revision:1,attributes:[next]}
  return {a,b,base,staff,owner,get:client(),item,put,records}
}

test('type exchange binds the preview to the user and value, cannot lose data silently or change grades',async t=>{
  const {a,b,item,staff}=await scenario(t)
  const outside=(await staff('outside','editor','outside')).call
  const endpoint='/definitions/preview'
  await outside(endpoint,payload,403)
  await a(endpoint,{...payload,revision:0},409)
  await a(endpoint,{...payload,attribute:{...next,verified:false}},422)
  await a(endpoint,{...payload,attribute:{...next,value:'T-second'}},422)
  await a(endpoint,{...payload,attribute:{...next,source:'T-other'}},422)
  await a('/drafts',{item,reason},422)
  const preview=await a(endpoint,payload)
  assert.deepEqual(preview.before.value,original.choices)
  assert.equal(preview.after.value,'T-first')
  assert.ok(preview.losses.some(s=>s.includes('T-second')))
  assert.ok(!JSON.stringify(preview).includes(grant.evidence))
  const conversion={stamp:preview.stamp,confirmed:true,resolution:'T-resolved'}
  await b('/drafts',{item,conversion,reason},409)
  await a('/drafts',{item,conversion:{...conversion,confirmed:false},reason},422)
  await a('/drafts',{item,conversion:{...conversion,resolution:''},reason},422)
  await a('/drafts',{item:{...item,grade:'T-other'},conversion,reason},422)
  await a('/drafts',{item:{...item,attributes:[{...next,value:'T-other'}]},conversion,reason},409)
  assert.equal((await a('/state')).drafts.filter(d=>d.status==='draft').length,0)
  await a('/drafts',{item,conversion,reason})
  await a('/drafts',{item,conversion,reason},409)
})

test('manually resolved conversion needs a second reviewer and a new exact grant before mobile sync',async t=>{
  const {a,b,item,get,put,records}=await scenario(t)
  const {stamp}=await a('/definitions/preview',payload)
  const {id}=await a('/drafts',{item,reason,conversion:{stamp,confirmed:true,resolution:'T-resolved'}})
  const path='/drafts/'+id+'/'
  const draft=(await a('/state')).drafts.find(d=>d.id===id)
  assert.equal(draft.conversion.resolution,'T-resolved')
  assert.equal(draft.before.attributes[0].definition.id,'prior')
  await a(path+'submit',{})
  await a(path+'approve',{},403)
  await b(path+'approve',{})
  await b(path+'publish',{},422)
  assert.equal((await get('/items/c')).revision,1)
  put([...records,item])
  await b(path+'publish',{})
  const row=await get('/items/c')
  assert.equal(row.revision,2)
  assert.deepEqual(row.attributes,[next])
  assert.equal(row.grade,records[3].grade)
  assert.ok(!JSON.stringify(row).includes('T-resolved'))
  assert.ok((await a('/state')).audit.some(r=>r.action==='definition:convert'&&r.target==='c'))
  const delta=await get('/sync?lite=1')
  await verifyOffline(merge(loadGuide(),delta),delta.offline)
  assert.deepEqual(delta.offline.sync.items.find(i=>i.id==='c').attributes,[next])
})
