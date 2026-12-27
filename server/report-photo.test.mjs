// SYNTHETIC ISOLATED TEST ONLY. Three-channel test bytes, never real photographs.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {setup,seed} from './fixtures.mjs'
import {openDB} from './db.mjs'

const rgb=Buffer.from([1,2,3,4,5,6]).toString('base64')
const sha256=createHash('sha256').update('2x1:'+rgb).digest('hex')
const photo={purpose:'case-only',consent:true,original:true,privacyChecked:true,width:2,height:1,
  proof:'case-evidence',sha256,rgb}
const report={type:'report',itemId:'R',category:'safety',reason:'TEST',source:'TEST',unknownTime:true,photo}
const check={itemId:'R',proof:photo.proof,sha256}
const grant={...check,subject:'submitter',verifiedBy:'independent',purpose:'case-only',
  approved:true,privacyChecked:true,authentic:true,from:'2026-01-01T00:00:00Z',
  until:new Date(Date.now()+3600000).toISOString()}
const assignment={assignee:'checker',status:'assigned',comment:'test',revision:0,allowPhoto:true}
const view={revision:1,reason:'verify-source'}
async function scenario(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-report-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const reportRegistry=join(dir,'private.json')
  const {client,user,staff,dbPath}=await setup(t,null,{seed,reportRegistry})
  const owner=(await staff('owner')).call,mod=(await staff('checker','moderator','A')).call
  const reporter=await user('submitter')
  const {subject}=await reporter.call('/reports/options')
  assert.ok(subject&&subject!==grant.subject)
  const put=rows=>writeFileSync(reportRegistry,JSON.stringify(rows.map(r=>({...r,
    subject:r.subject===grant.subject?subject:r.subject,verifiedBy:r.verifiedBy===grant.subject?subject:r.verifiedBy}))))
  const count=()=>{
    const db=openDB(dbPath)
    try{return db.one('SELECT COUNT(*) AS n FROM report_photos').n}finally{db.close()}
  }
  return {owner,mod,client,user,staff,reporter,u:reporter.call,put,count,dbPath}
}

test('photo preflight and receipt both require exact independent proof, purpose, dimensions and pixels',async t=>{
  const {u,put,count,user}=await scenario(t)
  const pre='/reports/photo-check'
  assert.equal((await u('/reports/options')).photos,false)
  await u(pre,check,403)
  await u('/reports',report,403)
  for(const bad of [{approved:false},{privacyChecked:false},{purpose:'catalogue'},{subject:'other'},
    {verifiedBy:grant.subject},{authentic:false},{until:'2001-01-01T00:00:00Z'},{sha256:'x'.repeat(64)}]){
    put([{...grant,...bad}])
    await u(pre,check,403)
    await u('/reports',report,403)
  }
  put([grant])
  assert.equal((await u('/reports/options')).photos,true)
  await u(pre,check)
  for(const patch of [{consent:false},{privacyChecked:false},{original:false},{purpose:'share'},
    {metadata:'old'},{rgb:rgb+'='},{width:1,height:2},{width:1024},{width:0},{height:-1},
    {rgb:Buffer.alloc(6).toString('base64')},{src:'image'},{file:'raw'}]){
    await u('/reports',{...report,photo:{...photo,...patch}},422)
  }
  await (await user('other')).call('/reports',report,403)
  put([])
  await u('/reports',report,403)
  assert.equal(count(),0)
  assert.deepEqual((await u('/reports')).reports,[])
})

test('only an explicitly permitted assignee may open private pixels with reason. No catalog, list or audit leakage',async t=>{
  const {u,owner,mod,staff,user,client,put,count}=await scenario(t)
  const wrong=(await staff('wrong','moderator','B')).call
  const other=(await user('other')).call
  put([grant])
  const {id}=await u('/reports',report)
  const path='/reports/'+id,photoPath=path+'/photo'
  await u('/reports/photo-check',check,409)
  await u('/reports',report,409)
  assert.equal(count(),1)
  await mod(path,assignment,403)
  await mod(path,{...assignment,allowPhoto:undefined})
  await mod(photoPath,view,403)
  await owner(path,{...assignment,revision:1})
  const request={...view,revision:2}
  await mod(photoPath,view,409)
  await owner(photoPath,request,403)
  await wrong(photoPath,request,403)
  await other(photoPath,{},403,'DELETE')
  await mod(photoPath,{...request,reason:''},422)
  assert.deepEqual(await mod(photoPath,request),{width:2,height:1,rgb})
  const state=await owner('/state')
  assert.ok(state.audit.some(e=>e.action==='report:photo-view'&&e.actor==='checker'&&e.target===id))
  for(const obj of [state,await mod('/state'),await u('/reports'),await client()('/sync')]){
    assert.doesNotMatch(JSON.stringify(obj),new RegExp(rgb+'|case-evidence|'+sha256))
  }
  assert.ok(!JSON.stringify(state).includes(grant.subject))
  put([])
  await mod(photoPath,request,403)
  put([grant])
  await u(photoPath,{},200,'DELETE')
  assert.equal(count(),0)
  assert.equal((await u('/reports')).reports[0].hasPhoto,false)
  await mod(photoPath,request,403)
  assert.equal((await client()('/sync')).version,1)
})

test('erasure on closure, moderator removal, expiry or account deletion does not require the registry',async t=>{
  const {u,mod,owner,put,count,reporter,dbPath}=await scenario(t)
  for(const action of ['resolved','erase','expire','account']){
    const proof='test-'+action
    put([{...grant,proof}])
    const {id}=await u('/reports',{...report,photo:{...photo,proof}})
    const path='/reports/'+id
    await owner(path,assignment)
    put([])
    if(action==='resolved')await mod(path,{revision:1,status:'resolved',comment:'test'})
    if(action==='erase')await mod(path+'/photo',{revision:1,reason:'privacy'},200,'DELETE')
    if(action==='expire'){
      const db=openDB(dbPath)
      try{db.run('UPDATE report_photos SET expires=0 WHERE id=?',id)}finally{db.close()}
      await u('/reports')
    }
    if(action==='account')await u('/account',{password:reporter.password},200,'DELETE')
    assert.equal(count(),0)
    await mod(path+'/photo',view,403)
  }
  const audit=(await owner('/state')).audit
  assert.equal(audit.filter(x=>x.action==='report:photo-delete').length,4)
})
