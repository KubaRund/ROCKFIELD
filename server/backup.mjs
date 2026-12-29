import {DatabaseSync} from 'node:sqlite'
import {statSync,readFileSync,writeFileSync,openSync,closeSync} from 'node:fs'
import {defaultPath,openDB,check,now} from './db.mjs'
import {hidden} from './prompt.mjs'
import {seal,unseal} from './sealed.mjs'

const max=128*1024*1024
const domain='ROCKFIELD-EDITORIAL-v1'
const header=Buffer.from(domain+'\n')
const strong=p=>check(typeof p==='string'&&p.length>=16&&p.length<=256,422,'Zvolte samostatné heslo o 16 až 256 znacích.')
function summary({version,at,items,definitions,drafts}){
  return {version,at,items:items.length,definitions:definitions.length,publications:drafts.length}
}
function verify(data){
  check(Number.isSafeInteger(data.version)&&data.version>0&&data.version<Number.MAX_SAFE_INTEGER-1)
  check(Number.isFinite(Date.parse(data.at)))
  for(const rows of [data.items,data.definitions,data.drafts])check(Array.isArray(rows))
  const items=new Map()
  for(const row of data.items){
    const it=JSON.parse(row.data)
    check(it.id===row.id&&!items.has(row.id)&&it.verified===true&&it.demo===false&&it.synthetic!==true)
    items.set(it.id,it)
  }
  const found=new Set()
  for(const row of data.drafts){
    const d=JSON.parse(row.data)
    const it=items.get(d.item.id)
    check(d.status==='published'&&it&&d.item.revision+1===it.revision&&d.author!==d.reviewer&&!found.has(it.id))
    found.add(it.id)
  }
  check(found.size===items.size)
  for(const it of items.values())check(it.kind==='area'?it.parentId==null:items.has(it.parentId))
  for(const row of data.definitions){
    if(row.data!=null)check(JSON.parse(row.data).id===row.id)
    check(Number.isSafeInteger(row.revision)&&row.revision>0)
  }
  return data
}
function snapshot(path){
  check(statSync(path).isFile())
  const db=new DatabaseSync(path,{readOnly:true})
  try{
    db.exec('BEGIN')
    const all=q=>db.prepare(q).all()
    check(all('PRAGMA quick_check')[0].quick_check==='ok')
    check(all('SELECT test FROM dataset')[0]?.test===0,403,'Zkušební databáze nelze použít.')
    const version=all('SELECT version FROM release')[0].version
    const items=all('SELECT id,data FROM items WHERE archived=0 ORDER BY id')
    const definitions=all('SELECT id,revision,data FROM definitions JOIN (SELECT id,MAX(revision) AS revision FROM definitions GROUP BY id) USING(id,revision) ORDER BY id')
    const published=new Map()
    for(const row of all("SELECT id,data FROM drafts WHERE json_extract(data,'$.status')='published' ORDER BY rowid")){
      const d=JSON.parse(row.data)
      // Preserve the author and independent review, but no superseded item,
      // private comments, historical media or unapproved draft fields.
      published.set(d.item.id,{id:row.id,author:d.author,reviewer:d.reviewer})
    }
    const drafts=items.map(row=>{
      const d=published.get(row.id)
      check(d,422,'Chybí doklad o vydání.')
      const item=JSON.parse(row.data)
      item.revision--
      return {id:d.id,data:JSON.stringify({...d,item,before:null,reason:'Obnova vydané revize',
        status:'published',comment:'',publishedFields:[]})}
    })
    return verify({version,at:now(),items,definitions,drafts})
  }finally{db.close()}
}
export function createArchive(source,destination,password){
  strong(password)
  check(destination.endsWith('.rfbackup'),422,'Použijte příponu .rfbackup.')
  const data=snapshot(source)
  const plain=Buffer.from(JSON.stringify(data))
  try{
    check(plain.length<=max-128,413)
    writeFileSync(destination,Buffer.concat([header,seal(plain,password,domain)]),{flag:'wx',mode:0o600})
  }finally{plain.fill(0)}
  return summary(data)
}
function decode(file,password){
  strong(password)
  const info=statSync(file)
  check(info.isFile()&&info.size<=max,413)
  const bytes=readFileSync(file)
  check(bytes.subarray(0,header.length).equals(header))
  const plain=unseal(bytes.subarray(header.length),password,domain)
  try{return verify(JSON.parse(plain.toString('utf8')))}
  finally{plain.fill(0)}
}
export const inspectArchive=(file,password)=>summary(decode(file,password))
export function restoreArchive(file,destination,password){
  const data=decode(file,password)
  check(destination.endsWith('.sqlite'),422,'Použijte novou cestu s příponou .sqlite.')
  // Never run SQL from the archive and never overwrite an existing database.
  closeSync(openSync(destination,'wx',0o600))
  const db=openDB(destination)
  try{
    db.tx(()=>{
      db.run('CREATE TABLE dataset (test INTEGER NOT NULL)')
      db.run('INSERT INTO dataset VALUES(0)')
      db.run('INSERT INTO release VALUES(1,?)',data.version+1)
      db.run('UPDATE distribution SET paused=1,revoked=1')
      db.run('INSERT INTO package_holds(start) VALUES(1)')
      for(const row of data.definitions)db.run('INSERT INTO definitions VALUES(?,?,?)',row.id,row.revision,row.data)
      for(const row of data.items)db.run('INSERT INTO items VALUES(?,?,0)',row.id,row.data)
      for(const row of data.drafts)db.run('INSERT INTO drafts VALUES(?,?)',row.id,row.data)
      db.audit('console','backup:restore','v'+data.version,data.at)
    })
    return summary(data)
  }finally{db.close()}
}
if(import.meta.main){
  try{
    const [mode,file,out]=process.argv.slice(2)
    if(!['create','inspect','restore'].includes(mode)||!file||(mode==='restore')!==!!out)
      throw Error('create soubor.rfbackup | inspect soubor.rfbackup | restore soubor.rfbackup novy.sqlite')
    const password=await hidden('Heslo zálohy')
    if(mode==='create')check(password===await hidden('Potvrzení hesla'),422,'Hesla se neshodují.')
    const result=mode==='create'?createArchive(defaultPath(),file,password):
      mode==='inspect'?inspectArchive(file,password):restoreArchive(file,out,password)
    console.log(JSON.stringify(result))
    if(mode==='restore')console.log('Nová databáze je pozastavená, bez účtů a bez osobních záznamů.')
  }catch(e){console.error(e.status?e.message:'Operaci nelze dokončit. Ověřte heslo, soubor a nepoužitý cíl.');process.exitCode=1}
}
