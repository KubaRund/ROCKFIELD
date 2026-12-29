import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,seed,item} from './fixtures.mjs'
import {openDB} from './db.mjs'

async function submitted(author,entry) {
  const {id}=await author.call('/drafts',{item:entry,reason:'test'})
  const prefix='/drafts/'+id+'/'
  await author.call(prefix+'submit',{})
  return prefix
}

test('independent selective review and publication exclude unselected changes',async t=>{
  const {client,staff}=await setup(t)
  const author=await staff('author'), reviewer=await staff('reviewer','reviewer','A')
  const prefix=await submitted(author,{...seed[3],name:'edited',length:18,protection:'pending'})
  await author.call(prefix+'approve',{fields:['length']},403)
  await reviewer.call(prefix+'approve',{fields:['length','name']})
  await author.call(prefix+'publish',{fields:['protection']},422)
  await author.call(prefix+'publish',{fields:['length']})
  const got=await client()('/items/R')
  assert.equal(got.length,18)
  assert.equal(got.name,seed[3].name)
  assert.equal(got.protection,undefined)
  const {drafts,audit}=await author.call('/state')
  assert.deepEqual(drafts[0].approvedFields,['length','name'])
  assert.deepEqual(drafts[0].publishedFields,['length'])
  assert.match(audit.find(e=>e.action==='publish').reason,/length/)
  await author.call(prefix+'publish',{fields:['name']},409)
})

test('coherent changes cannot be split at either step',async t=>{
  const {staff}=await setup(t)
  const a=await staff('author'),b=await staff('approver')
  const p=await submitted(a,{...seed[3],grade:'5',scale:'test',length:12})
  for(const fields of [[],['id'],['grade'],['grade','grade'],['length','constructor'],null]){
    await b.call(p+'approve',{fields},422)
  }
  await b.call(p+'approve',{})
  await b.call(p+'publish',{fields:['scale']},422)
  await b.call(p+'publish',{fields:['scale','grade']})
  const rock=await submitted(a,{...seed[2],lat:1,lon:2,visibility:'exact'})
  await b.call(rock+'approve',{fields:['lat']},422)
  const changed=await submitted(a,{...seed[2],name:'changed',source:'new'})
  await b.call(changed+'approve',{fields:['name']},422)
  const fresh=await submitted(a,item('other','area',null,{revision:0}))
  await b.call(fresh+'approve',{fields:['name']},422)
})

test('selective publication cannot rebase silently onto another revision',async t=>{
  const {staff}=await setup(t)
  const a=await staff('author'),b=await staff('approver')
  const p=await submitted(a,{...seed[3],length:11,name:'v2'})
  const q=await submitted(a,{...seed[3],grade:'6'})
  await b.call(p+'approve',{fields:['length']})
  await b.call(q+'approve',{})
  await b.call(q+'publish',{})
  await b.call(p+'publish',{fields:['length']},409)
})

test('owner export requires fresh code, purpose and explicit current rights throughout ancestry',async t=>{
  const {staff,dbPath}=await setup(t)
  const a=await staff('owner'), other=await staff('reviewer','reviewer','A')
  const params={password:a.password,otp:a.otp,ids:['A','S','K','R','B','X'],reason:'approval test'}
  await other.call('/export',params,403)
  await a.call('/export',params,401)
  const empty=await a.call('/export',{...params,otp:a.newOtp()})
  assert.deepEqual(empty.items,[])
  const db=openDB(dbPath)
  try {
    for(const entry of seed.filter(x=>x.id!=='B')){
      const data={...entry,verified:true,checkedAt:new Date().toISOString(),proof:'private',
        demo:false,rights:{...entry.rights,export:true}}
      if(entry.id==='K')Object.assign(data,{lat:1,lon:2,visibility:'hidden',photos:[{src:'private'}]})
      if(entry.id==='R')data.expiresAt='2020-01-01T00:00:00Z'
      db.run('UPDATE items SET data=? WHERE id=?',JSON.stringify(data),data.id)
    }
  }finally{db.close()}
  params.otp=a.newOtp()
  await a.call('/export',{...params,reason:''},422)
  const result=await a.call('/export',params)
  assert.deepEqual(result.items.map(i=>i.id),['A','S','K'])
  assert.deepEqual(result.omitted,['R','B','X'])
  assert.equal(result.items[2].lat,undefined)
  assert.equal(result.items[2].photos,undefined)
  assert.ok(!JSON.stringify(result).includes('private'))
  await a.call('/export',params,401)
  const {audit}=await a.call('/state')
  assert.ok(audit.filter(e=>e.action==='export').length===2)
  assert.ok(!JSON.stringify(audit).includes(a.password))
})
