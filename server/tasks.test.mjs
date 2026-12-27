// Isolated synthetic staff and database. These tasks never enter a public package.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setup} from './fixtures.mjs'
test('editorial assignments respect scope, revision, owner decisions and cancellation',async t=>{
  const {client,staff}=await setup(t)
  const owner=await staff('owner'),editor=await staff('editor','editor','A')
  const other=await staff('other','editor','B')
  const a=owner.call,b=editor.call,c=other.call
  const due=new Date(Date.now()+3600000).toISOString()
  const task={itemId:'R',field:'restrictions',assignee:'editor',priority:'urgent',due,reason:'TEST'}
  await b('/tasks',task,403)
  await a('/tasks',{...task,assignee:'other'},403)
  await a('/tasks',{...task,due:'invalid'},422)
  await a('/tasks',{...task,field:'private'},422)
  const {taskId}=await a('/tasks',task)
  const path='/tasks/'+taskId
  assert.equal((await c('/state')).tasks.length,0)
  assert.equal((await b('/state')).tasks[0].due,due)
  await c(path,{revision:1,status:'waiting'},403)
  await b(path,{revision:1,status:'waiting',assignee:'owner'},403)
  await b(path,{revision:1,status:'waiting'})
  await a(path,{revision:1,status:'closed'},409)
  await b(path,{revision:2,status:'closed'},403)
  await a(path,{revision:2,status:'open',assignee:'owner',due,reason:'TEST handover'})
  assert.equal((await b('/state')).tasks.length,0)
  await a(path,{revision:3,status:'closed',reason:'TEST close'})
  const result=await a('/state')
  assert.equal(result.tasks[0].status,'closed')
  assert.equal(result.audit.filter(event=>event.action.startsWith('task:')).length,4)
  assert.equal(JSON.stringify(await client()('/sync')).includes('TEST'),false)
})
