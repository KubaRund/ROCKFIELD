// SYNTHETIC ISOLATED TEST ONLY. No real content, media, grants or accounts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed,item} from './fixtures.mjs'
import {openDB} from './db.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPreview,reviewPayload} from '../admin/form.mjs'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const reason='test'
const proof=()=>({source:grant.source,proof:'new-reference',verified:true,checkedAt:new Date().toISOString(),
  expiresAt:new Date(Date.now()+3600000).toISOString(),rights:{...grant.rights}})
const commit=(scope,preview,ids)=>({...scope,stamp:preview.stamp,ids,confirmed:true,reason})
const path=id=>'/drafts/'+id+'/'
test('custom fields require separate verification in archive and historical batch snapshots',async t=>{
  const {dbPath,staff}=await setup(t)
  const a=(await staff('writer')).call,b=(await staff('checker')).call
  await a('/archive',{id:'R',revision:1,reason})
  const {ids}=await a('/import',{items:[{...seed[1],name:'changed'}],confirmed:true,reason,batchId:'test'})
  await publish(a,b,ids[0])
  const db=openDB(dbPath)
  try{
    db.run("UPDATE items SET data=json_set(data,'$.attributes',json('[{}]')) WHERE id='R'")
    db.run("UPDATE drafts SET data=json_set(data,'$.before.attributes',json('[{}]')) WHERE id=?",ids[0])
  }finally{db.close()}
  for(const [scope,id] of [[{archive:['R']},'R'],[{batchId:'test'},'S']]){
    const p=await a('/restore/preview',scope)
    assert.ok(p.rows[0].conflict)
    await a('/restore',commit(scope,p,[id]),409)
  }
})
async function publish(a,b,id,fields){
  await a(path(id)+'submit',{})
  await b(path(id)+'approve',{fields})
  await b(path(id)+'publish',{fields})
}

test('archive creates only scoped unpublished drafts, resets evidence, guards dependencies, records audit',async t=>{
  const sample=structuredClone(seed)
  Object.assign(sample[2],proof(),{proof:'old',restrictions:items[3].restrictions})
  const {client,staff}=await setup(t,sample)
  const a=(await staff('owner')).call,b=(await staff('editor','editor','A')).call
  const other=(await staff('other','editor','B')).call
  const mod=(await staff('moderator','moderator','A')).call
  await a('/archive',{id:'K',revision:1,reason})
  const scope={archive:['R','K']}
  await other('/restore/preview',scope,403)
  await mod('/restore/preview',scope,403)
  const preview=await b('/restore/preview',scope)
  assert.deepEqual(preview.rows.map(r=>r.id),['K','R'])
  assert.ok(!JSON.stringify(preview).includes('old'))
  const req=commit(scope,preview,['K','R'])
  await b('/restore',{...req,confirmed:false},422)
  await b('/restore',{...req,ids:['K','K']},422)
  await other('/restore',req,403)
  await b('/restore',{...req,ids:['K','X']},409)
  assert.equal((await b('/state')).drafts.length,0)
  const {ids}=await b('/restore',req)
  await b('/restore',req,409)
  const s=await a('/state')
  assert.equal(s.version,2)
  assert.equal(s.drafts.length,2)
  const d=s.drafts.find(x=>x.item.id==='K')
  assert.equal(d.status,'draft')
  assert.equal(d.restore.pending,true)
  assert.equal(d.item.restrictions[0].verified,false)
  assert.ok(!d.item.proof&&!d.item.photos&&!d.item.checkedAt&&!d.item.expiresAt&&!d.item.verified)
  assert.ok(!Object.values(d.item.rights).some(Boolean))
  assert.ok(s.audit.some(x=>x.action==='restore:archive'&&x.actor==='editor'))
  await client()('/items/K',undefined,404)
  await b(path(ids[0])+'submit',{},409)
  await a(path(ids[0])+'publish',{},409)
  await a(path(ids[0])+'reproof',proof(),403)
  await b(path(ids[1])+'reproof',proof(),422)
  await b(path(ids[0])+'reproof',{...proof(),photos:[{}]},422)
  await b(path(ids[0])+'reproof',{...proof(),verified:false},422)
  await b(path(ids[0])+'reproof',proof())
  await b(path(ids[0])+'reproof',proof(),409)
  await publish(b,a,ids[0])
  await b(path(ids[1])+'reproof',proof())
  await publish(b,a,ids[1])
  assert.equal((await client()('/items/R')).revision,3)
})

test('batch reverses only published fields, reports later edits and new records, rejects stale or partial writes',async t=>{
  const {staff,client}=await setup(t)
  const a=(await staff('writer')).call,b=(await staff('checker')).call
  const editor=(await staff('editor','editor','A')).call
  const scope={batchId:'test'}
  const {ids}=await a('/import',{...scope,confirmed:true,reason,items:[
    {...seed[3],name:'changed',length:1},{...seed[2],name:'changed'},
    item('Q','area',null,{revision:0}),{...seed[1],name:'pending'}]})
  await publish(a,b,ids[0],['length'])
  await publish(a,b,ids[1])
  await publish(a,b,ids[2])
  await editor('/restore/preview',scope,403)
  const first=await a('/restore/preview',scope)
  const edit=await a('/drafts',{reason,item:{...seed[2],revision:2,name:'manual'}})
  await publish(a,b,edit.id)
  await a('/restore',commit(scope,first,['R','K']),409)
  const p=await a('/restore/preview',scope)
  assert.deepEqual(p.rows.filter(r=>!r.conflict).map(r=>r.id),['R'])
  assert.deepEqual(p.rows.find(r=>r.id==='R').changes,[{field:'length',from:1,to:null}])
  await a('/restore',commit(scope,p,['R','K']),409)
  assert.equal((await a('/state')).drafts.length,5)
  const staged=await a('/restore',commit(scope,p,['R']))
  const d=(await a('/state')).drafts.find(x=>x.id===staged.ids[0])
  assert.equal(d.item.name,'R')
  assert.equal(d.item.length,undefined)
  assert.equal(d.restore.batchId,'test')
  assert.equal((await client()('/items/R')).length,1)
  await a(path(d.id)+'reproof',proof())
  await a(path(d.id)+'submit',{})
  await a(path(d.id)+'approve',{},403)
  await b(path(d.id)+'approve',{})
  await b(path(d.id)+'publish',{})
  assert.equal((await client()('/items/R')).length,undefined)
  assert.equal((await client()('/items/K')).name,'manual')
})

test('old registry grant cannot redistribute restored text or authorize its offline package',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'rf-restore-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'registry.json')
  const {staff,client}=await setup(t,undefined,{registry})
  const a=(await staff('writer')).call,b=(await staff('checker')).call
  const row={...items[0],expiresAt:proof().expiresAt}
  writeFileSync(registry,JSON.stringify([{...grant,id:row.id,reviewer:'checker',until:row.expiresAt,sha256:digest(row)}]))
  const draft=await a('/drafts',{item:{...row,revision:0,proof:grant.evidence},reason})
  await publish(a,b,draft.id)
  await a('/archive',{id:row.id,revision:1,reason})
  const scope={archive:[row.id]}
  const p=await a('/restore/preview',scope)
  const {ids}=await a('/restore',commit(scope,p,scope.archive))
  await a(path(ids[0])+'reproof',proof())
  await a(path(ids[0])+'submit',{})
  await b(path(ids[0])+'approve',{})
  await b(path(ids[0])+'publish',{},422)
  const live=await client()('/sync')
  assert.deepEqual(live.items,[])
  assert.deepEqual(live.offline.sync.items,[])
  const saved=(await a('/state')).drafts[0]
  assert.equal(saved.status,'approved')
  const approved=reviewPayload(reviewPreview(saved,saved.approvedFields))
  writeFileSync(registry,JSON.stringify([{...grant,id:row.id,reviewer:'checker',until:approved.expiresAt,
    checkedAt:approved.checkedAt,evidence:saved.item.proof,sha256:digest(approved)}]))
  await b(path(ids[0])+'publish',{})
  assert.deepEqual((await client()('/sync')).offline.sync.items,[approved])
})
