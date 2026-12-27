// SYNTHETIC ISOLATED TEST ONLY. No actual accounts, catalogue, evidence or sources.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed} from './fixtures.mjs'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {reviewPayload} from '../admin/form.mjs'

const reason='test'
const sensitive='T-hidden'
const rows=seed.map(r=>({...r,description:sensitive,proof:sensitive,protection:sensitive,length:2}))
const base={username:'worker',role:'editor',areaId:'A',revision:0,read:['name','length'],write:['length'],review:[],reason}
const patch={item:{id:'R',revision:1},changes:{length:5},reason}
const set=(owner,details={},status=200)=>owner.call('/field-access',{...base,...details,
  password:owner.password,otp:owner.newOtp()},status)

async function fixture(t,role='editor'){
  const server=await setup(t,rows)
  const owner=await server.staff('owner')
  const worker=await server.staff('worker',role,'A')
  async function login(){
    const auth=await server.client()('/admin/login',{username:'worker',password:worker.password,otp:worker.newOtp()})
    return server.client(auth.token,'/admin')
  }
  return {...server,worker,owner,o:owner.call,login}
}

test('fresh owner authentication, role ceiling, revision, session invalidation and audit',async t=>{
  const {owner,worker,o,login}=await fixture(t)
  await worker.call('/field-access',base,403)
  await o('/field-access',base,401)
  await set(owner,{role:'reviewer'},409)
  await set(owner,{areaId:'B'},409)
  await set(owner,{username:'owner'},403)
  await set(owner,{review:['length']},422)
  await set(owner,{write:['description']},422)
  await set(owner,{read:['__proto__']},422)
  await set(owner,{read:['name','name']},422)
  await set(owner)
  await worker.call('/state',undefined,401)
  const limited=await login()
  await set(owner,{},409)
  const state=await o('/state')
  assert.equal(state.fieldPolicies[0].revision,1)
  assert.ok(state.audit.some(a=>a.action==='fields:set'&&a.target==='worker'&&!a.reason.includes(owner.password)))
  assert.deepEqual((await limited('/state')).fieldPolicy.write,['length'])
  await set(owner,{revision:1,reset:true,read:undefined,write:undefined,review:undefined})
  await limited('/state',undefined,401)
  assert.ok((await (await login())('/state')).items.some(i=>i.description===sensitive))
  assert.ok((await o('/state')).audit.some(a=>a.action==='fields:reset'))
})

test('inherited read policy covers descendants, versions, notes, definitions, tasks and indirect API paths',async t=>{
  const {owner,o,login}=await fixture(t)
  const {taskId}=await o('/tasks',{itemId:'R',field:'description',priority:'normal',reason:sensitive,
    assignee:'worker',due:new Date(Date.now()+3600_000).toISOString()})
  await o('/definitions',{definition:{id:'meta',label:sensitive,kind:'route',type:'text',revision:1,filter:false},revision:0,reason})
  const {id}=await o('/drafts',{item:{...rows[3],length:7,description:sensitive+'-changed'},reason:sensitive})
  await o('/drafts/'+id+'/submit',{})
  await set(owner)
  const call=await login()
  const state=await call('/state')
  assert.deepEqual(state.items.map(x=>x.id).sort(),['A','K','R','S'])
  for(const item of state.items)assert.deepEqual(Object.keys(item).sort(),['id','kind','length','name','parentId','revision'])
  assert.ok(!JSON.stringify(state).includes(sensitive))
  for(const key of ['tasks','users','reports','audit','archived','definitions','batches'])assert.deepEqual(state[key],[])
  for(const path of ['/restore','/restore/preview','/definitions','/definitions/for','/definitions/preview',
    '/definitions/batch','/tasks/'+taskId,'/import','/export','/packages','/archive','/collections','/drafts/'+id+'/reproof'])
    await call(path,{itemId:'R',id:'R',reason},403)
  await call('/drafts',{...patch,item:{id:'X',revision:1}},403)
  await call('/drafts',{...patch,item:{id:'R',revision:0}},409)
  await call('/drafts',{item:{...rows[3],length:7},reason},403)
  for(const changes of [{name:'T-new'},{description:'x'},{parentId:'X'},{source:'x'},{rights:{}},{photos:[]},{attributes:[]}])
    await call('/drafts',{...patch,changes},403)
})

test('a limited edit keeps protected fields intact and uses ordinary independent publication',async t=>{
  const {owner,o,login,client}=await fixture(t)
  await set(owner)
  const call=await login()
  const {id}=await call('/drafts',patch)
  const path='/drafts/'+id+'/'
  const d=(await o('/state')).drafts[0]
  assert.deepEqual(d.item,{...rows[3],length:5})
  assert.ok(!JSON.stringify(await call('/state')).includes(sensitive))
  await call(path+'submit',{})
  await call(path+'approve',{fields:['length']},403)
  await call(path+'publish',{},403)
  await o(path+'approve',{})
  await o(path+'publish',{})
  const live=await client()('/items/R')
  assert.equal(live.length,5)
  assert.equal(live.description,sensitive)
  assert.equal(live.revision,2)
})

test('limited review requires explicit allowed fields, excludes hidden changes and is rechecked at release',async t=>{
  const {owner,o,login,client}=await fixture(t,'reviewer')
  const policy={role:'reviewer',write:[],review:['length']}
  await set(owner,policy)
  const call=await login()
  async function propose(id){
    const row=rows.find(x=>x.id===id)
    const draft=await o('/drafts',{item:{...row,length:9,description:sensitive+'-edited'},reason:sensitive})
    const path='/drafts/'+draft.id+'/'
    await o(path+'submit',{})
    return path
  }
  const path=await propose('R')
  const state=await call('/state')
  assert.ok(!JSON.stringify(state).includes(sensitive))
  assert.deepEqual(state.drafts[0].reviewable,['length'])
  await call(path+'approve',{},403)
  await call(path+'approve',{fields:['description']},403)
  await call(path+'approve',{fields:['length','description']},403)
  await call(path+'approve',{fields:['length']})
  await o(path+'publish',{})
  const live=await client()('/items/R')
  assert.equal(live.length,9)
  assert.equal(live.description,sensitive)
  const waiting=await propose('S')
  await call(waiting+'approve',{fields:['length']})
  await set(owner,{...policy,revision:1,review:[]})
  await o(waiting+'publish',{},403)
  assert.equal((await client()('/items/S')).length,2)
})

test('a changed role or area never silently widens previously restricted account rights',async t=>{
  const {owner,o,login}=await fixture(t)
  await set(owner)
  await o('/roles',{username:'worker',role:'reviewer',areaId:'B',reason,password:owner.password,otp:owner.newOtp()})
  const call=await login()
  const state=await call('/state')
  assert.ok(!JSON.stringify(state).includes(sensitive))
  assert.deepEqual(state.fieldPolicy.read,[])
  await call('/drafts',{...patch,item:{id:'X',revision:1}},403)
})

test('moderator projection shields reports and attachments',async t=>{
  const {owner,login,user}=await fixture(t,'moderator')
  const reporter=await user('reporter')
  const report=await reporter.call('/reports',{itemId:'R',type:'report',reason:sensitive,source:sensitive,observedAt:new Date().toISOString()})
  await set(owner,{role:'moderator',write:[]})
  const call=await login()
  const state=await call('/state')
  assert.ok(!JSON.stringify(state).includes(sensitive))
  assert.deepEqual(state.reports,[])
  await call('/reports/'+report.id,{status:'assigned',comment:'x',revision:0},403)
  await call('/reports/'+report.id+'/photo',{},403)
})

test('strict D05 release covers the full row after a partial edit and moderator projection remains restricted',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'rf-field-access-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff}=await setup(t,undefined,{registry})
  const owner=await staff('owner'),checker=await staff('checker')
  const worker=await staff('worker','editor','a'),mod=await staff('moderator','moderator','a')
  const end=new Date(Date.now()+3600_000).toISOString()
  const row={...items[0],revision:0,expiresAt:end,proof:grant.evidence,description:sensitive}
  const approved=item=>({...grant,id:item.id,reviewer:'checker',until:end,sha256:digest(reviewPayload(item))})
  const put=entries=>writeFileSync(registry,JSON.stringify(entries))
  const prepare=async(call,data)=>{
    const {id}=await call('/drafts',data)
    const path='/drafts/'+id+'/'
    await call(path+'submit',{})
    await checker.call(path+'approve',{})
    return path+'publish'
  }
  put([approved(row)])
  await checker.call(await prepare(owner.call,{item:row,reason}),{})
  await set(owner,{areaId:'a',write:['name']})
  await set(owner,{areaId:'a',username:'moderator',role:'moderator',write:[]})
  const login=async(username,user)=>client((await client()('/admin/login',{
    username,password:user.password,otp:user.newOtp()})).token,'/admin')
  const limited=await login('worker',worker),moderator=await login('moderator',mod)
  for(const call of [limited,moderator]){
    const state=await call('/state')
    assert.equal(state.items[0].name,row.name)
    assert.ok(!JSON.stringify(state).includes(sensitive))
    assert.ok(!JSON.stringify(state).includes(grant.evidence))
  }
  const name='T-edited'
  const path=await prepare(limited,{item:{id:'a',revision:1},changes:{name},reason})
  await checker.call(path,{},422)
  assert.equal((await client()('/items/a')).name,row.name)
  put([approved(row),approved({...row,name,revision:1})])
  await checker.call(path,{})
  const published=await client()('/items/a')
  assert.equal(published.name,name)
  assert.equal(published.description,sensitive)
  put([])
  assert.deepEqual((await moderator('/state')).items,[])
})

test('a submitted proposal cannot be issued by another user after the author loses write access',async t=>{
  const {owner,worker,o}=await fixture(t)
  const {id}=await worker.call('/drafts',{item:{...rows[3],length:7},reason})
  const path='/drafts/'+id+'/'
  await worker.call(path+'submit',{})
  await o(path+'approve',{})
  await set(owner,{write:[]})
  await o(path+'publish',{},403)
})
