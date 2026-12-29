// Ephemeral local records only. No input from a real catalogue or user account.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {join,dirname} from 'node:path'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {setup} from './fixtures.mjs'
import {openDB} from './db.mjs'
import {createServer} from './main.mjs'

test('editorial backup refuses a test dataset or absent database and never creates the source',async t=>{
  const {dbPath}=await setup(t)
  const {createArchive}=await import('./backup.mjs')
  const target=dbPath+'.rfbackup'
  assert.throws(()=>createArchive(dbPath,target,randomUUID()))
  assert.throws(()=>createArchive(dbPath+'.missing',target,randomUUID()))
  assert.ok(!existsSync(target)&&!existsSync(dbPath+'.missing'))
})

test('restore is isolated, paused and excludes personal data and current access',async t=>{
  const {dbPath,staff,user}=await setup(t,null,{registry:null})
  const {createArchive,inspectArchive,restoreArchive}=await import('./backup.mjs')
  const dir=dirname(dbPath)
  const password=randomUUID(),file=join(dir,'private.rfbackup'),out=join(dir,'restored.sqlite')
  const a=await staff('backup_admin')
  const u=await user('backup_reader')
  await u.call('/journal',{version:0,entries:[{id:'secret',note:'TEST PRIVATE'}]},200,'PUT')
  const definition={id:'extra',label:'TEST INTERNAL',kind:'area',type:'text',revision:1,filter:false}
  const source=openDB(dbPath)
  try{
    source.run('INSERT INTO definitions VALUES(?,?,?)',definition.id,1,JSON.stringify(definition))
    source.run('INSERT INTO drafts VALUES(?,?)','test',JSON.stringify({status:'approved',author:'test',item:{}}))
  }finally{source.close()}
  assert.throws(()=>createArchive(dbPath,file,'short'))
  const summary=createArchive(dbPath,file,password)
  assert.equal(summary.version,1)
  assert.equal(summary.definitions,1)
  assert.deepEqual(inspectArchive(file,password),summary)
  assert.throws(()=>createArchive(dbPath,file,password))
  const raw=readFileSync(file)
  for(const s of ['TEST INTERNAL','TEST PRIVATE',password,'backup_admin',a.password])assert.equal(raw.includes(s),false)
  assert.throws(()=>restoreArchive(file,out,randomUUID()))
  assert.ok(!existsSync(out))
  raw[raw.length-1]^=1
  writeFileSync(file+'.broken',raw)
  assert.throws(()=>restoreArchive(file+'.broken',out,password))
  assert.ok(!existsSync(out))
  assert.throws(()=>restoreArchive(file,dbPath,password))
  restoreArchive(file,out,password)
  assert.throws(()=>restoreArchive(file,out,password))
  const restored=openDB(out)
  try{
    assert.equal(restored.one('SELECT paused FROM distribution').paused,1)
    assert.equal(restored.one('SELECT version FROM release').version,2)
    assert.equal(restored.one('SELECT test FROM dataset').test,0)
    for(const table of ['accounts','authenticators','sessions','journals','reports','report_photos','polls','drafts','tasks']){
      assert.equal(restored.one('SELECT count(*) AS n FROM '+table).n,0)
    }
    assert.equal(JSON.parse(restored.one('SELECT data FROM definitions').data).label,definition.label)
    assert.ok(restored.one("SELECT 1 FROM events WHERE action='backup:restore'"))
  }finally{restored.close()}
  const service=createServer({dbPath:out,registry:null})
  await new Promise(resolve=>service.listen(0,'127.0.0.1',resolve))
  try{
    const response=await fetch('http://127.0.0.1:'+service.address().port+'/api/v1/sync?since=0')
    const body=await response.json()
    assert.equal(body.withdrawn,true)
    assert.deepEqual(body.items,[])
  }finally{await new Promise(resolve=>service.close(resolve))}
  assert.equal((await u.call('/journal')).entries.length,1)
})
