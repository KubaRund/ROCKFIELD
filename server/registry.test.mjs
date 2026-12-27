// SYNTHETIC ISOLATED TEST ONLY. No real catalogue, publisher, approval or media.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {setup} from './fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'

const sha=s=>createHash('sha256').update(s).digest('hex')
const digest=x=>sha(JSON.stringify(x))
const future=new Date(Date.now()+3600000).toISOString()
const sourceRows=items.map(({restrictions,...row})=>({...row,revision:0,expiresAt:future,proof:grant.evidence}))
function approve({proof,photos,...row}){
  return {...grant,id:row.id,reviewer:'checker',until:future,rights:row.rights,
    sha256:digest({...row,revision:row.revision+1})}
}

async function strict(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-transfer-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff}=await setup(t,undefined,{registry})
  const writer=await staff('writer')
  const editor=await staff('checker')
  const put=rows=>writeFileSync(registry,JSON.stringify(rows))
  const a=writer.call, b=editor.call
  async function publish(item,id=null,status=200){
    id??=(await a('/drafts',{item,reason:'test'})).id
    const path='/drafts/'+id+'/'
    await a(path+'submit',{})
    await b(path+'approve',{})
    await b(path+'publish',{},status)
  }
  return {a,b,get:client(),put,publish,writer,staff}
}

test('exact import grants are per row and batch writes are atomic, idempotent and private',async t=>{
  const {a,get,put,publish}=await strict(t)
  const rows=[sourceRows[0],{...sourceRows[0],id:'b',name:'T-B',width:1,order:1}]
  const batch={batchId:'test',items:rows,confirmed:true,reason:'test'}
  const approvals=rows.map(row=>({...approve(row),scope:row.id,intakeSha256:digest(row)}))
  put(approvals.slice(0,1))
  await a('/import',batch,403)
  assert.deepEqual((await a('/state')).drafts,[])
  put(approvals)
  assert.equal((await a('/state')).capabilities.import,true)
  await a('/import',{...batch,items:[{...rows[0],proof:'changed'}]},403)
  await a('/import',{...batch,items:[{...rows[0],source:'changed'}]},403)
  await a('/import',{...batch,items:[{...rows[0],name:'x'.repeat(1048576)}]},413)
  put([{...approvals[0],reviewer:'writer'},approvals[1]])
  await a('/import',batch,403)
  put(approvals)
  const first=await a('/import',batch)
  assert.deepEqual(await a('/import',batch),first)
  assert.equal((await a('/state')).drafts.length,2)
  assert.deepEqual((await get('/sync')).items,[])
  await publish(rows[1],first.ids[1])
  assert.equal((await get('/items/b')).width,1)
  assert.ok(!(JSON.stringify(await get('/sync'))).includes(grant.evidence))
})

test('text export requires exact registry and inherited rights, reauthentication and audit',async t=>{
  const {a,get,put,publish,writer}=await strict(t)
  const parent={...sourceRows[0],rights:{...grant.rights,export:true}}
  const child=sourceRows[1]
  const grants=[approve(parent),approve(child)]
  put(grants)
  await publish(parent)
  await publish(child)
  const data={ids:['a','s'],password:writer.password,otp:writer.newOtp(),reason:'test'}
  await a('/export',{...data,otp:writer.otp},401)
  const result=await a('/export',data)
  assert.deepEqual(result.items.map(x=>x.id),['a'])
  assert.deepEqual(result.omitted,['s'])
  assert.ok(!JSON.stringify(result).includes(grant.evidence))
  assert.ok((await a('/state')).audit.some(r=>r.action==='export'))
  await a('/export',data,401)
  put([{...grants[0],rights:{...grant.rights,export:false}},grants[1]])
  await a('/export',{...data,otp:writer.newOtp()},403)
  assert.equal((await get('/sync')).withdrawn,true)
})
