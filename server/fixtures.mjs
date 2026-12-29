import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export function item(id,kind,parentId=null,extra={}) {
  return {id,kind,name:id,parentId,revision:1,source:'DEMO',demo:true,
    rights:{online:true,offline:true,print:false,share:false},...extra}
}
export const seed=[item('A','area'),item('S','sector','A'),item('K','rock','S'),
  item('R','route','K',{grade:'4+'}),item('B','area'),item('X','sector','B')]

export async function setup(t,initial=seed,strict=null) {
  const dir=mkdtempSync(join(tmpdir(),'rf-'))
  const dbPath=join(dir,'test.sqlite')
  const {createServer}=await import('./main.mjs')
  const server=createServer(strict?{dbPath,...strict}:{dbPath,seed:initial||[]})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    server.close()
    await once(server,'close')
    rmSync(dir,{recursive:true,force:true})
  })
  const base='http://127.0.0.1:'+server.address().port
  const client=(token='',prefix='')=>async (path, body=undefined, expected=200, method=body===undefined?'GET':'POST')=>{
    const r=await fetch(base+'/api/v1'+prefix+path,{method,headers:{
      'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)})
    const data=await r.json()
    assert.equal(r.status,expected,method+' '+prefix+path+' '+(data.error||''))
    return data
  }
  async function staff(username,role='owner',areaId=null) {
    const {createStaff,issueOtp}=await import('./manage.mjs')
    const password=createStaff(dbPath,username,role,areaId)
    const otp=issueOtp(dbPath,username)
    const {token}=await client()('/admin/login',{username,password,otp})
    return {password,otp,token,call:client(token,'/admin'),newOtp:()=>issueOtp(dbPath,username)}
  }
  async function user(username) {
    const password=randomUUID()
    const {token}=await client()('/register',{username,password})
    return {password,token,call:client(token)}
  }
  return {client,base,staff,user,dbPath}
}
