// SYNTHETIC ISOLATED TEST ONLY. No real location, catalogue, evidence or account.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {setup} from './fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'

const until=new Date(Date.now()+3600000).toISOString()
const source=items.map(({restrictions,visibility,...row})=>({...row,revision:0,expiresAt:until,proof:grant.evidence}))
const route=source.pop()
source.push({...route,scale:'alpha',routeType:'A'},
  {...route,id:'d',name:'T-D',scale:'alpha',grade:'6',routeType:'B'},
  {...route,id:'e',name:'T-E',scale:'beta',routeType:'A'},
  {...route,id:'f',name:'T-F',grade:null},
  {...route,id:'hidden',name:'T-H',visibility:'hidden'})
function approval({proof,...row}){
  return {...grant,reviewer:'checker',until,id:row.id,rights:row.rights,
    sha256:digest({...row,revision:row.revision+1})}
}

async function start(t){
  const dir=mkdtempSync(join(tmpdir(),'rf-collections-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const get=client()
  const owner=await staff('writer')
  const admin=owner.call
  const reviewer=(await staff('checker')).call
  async function publish(item){
    const {id}=await admin('/drafts',{item,reason:'test'})
    await admin('/drafts/'+id+'/submit',{})
    await reviewer('/drafts/'+id+'/approve',{})
    await reviewer('/drafts/'+id+'/publish',{})
  }
  const grants=source.map(approval)
  const put=g=>writeFileSync(registry,JSON.stringify(g))
  put(grants)
  for(const item of source)await publish(item)
  const version=(await get('/sync')).version
  const request=(selection={ids:['d','c']},id=0,revision=0)=>({version,id,revision,selection,action:'preview'})
  const edit=(body,status=200)=>admin('/collections',body,status)
  const read=()=>get('/collections')
  return {base,owner,get,admin,staff,put,grants,publish,version,request,edit,read}
}
const issue=(body,preview)=>({...body,action:'publish',hash:preview.hash,reason:'internal-only'})
const withdraw=({id,revision,version})=>({action:'revoke',id,revision,version,reason:'withdrawn'})

test('manual preview, order, replacement and withdrawal do not leak private data or mutate the catalogue',async t=>{
  const {version,read,admin,request,edit}=await start(t)
  const first=request()
  const preview=await edit(first)
  assert.deepEqual(preview.ids,['d','c'])
  assert.deepEqual(preview.added,['d','c'])
  assert.equal(preview.previousCount,0)
  assert.deepEqual(await read(),{version,collections:[]})
  const result=await edit(issue(first,preview))
  assert.deepEqual(result,{version,id:1,revision:1})
  await edit(issue(first,preview),409) // same submit after a lost response
  assert.deepEqual(await read(),{version,collections:[{id:1,revision:1,ids:['d','c']}]})
  const changed=request({ids:['c','d','e']},1,1)
  const delta=await edit(changed)
  assert.deepEqual(delta.added,['e'])
  assert.deepEqual(delta.removed,[])
  assert.deepEqual(delta.moved,['c','d'])
  assert.equal(delta.previousCount,2)
  assert.equal(delta.delta,1)
  assert.deepEqual((await read()).collections[0].ids,['d','c'])
  const next=await edit(issue(changed,delta))
  assert.equal(next.revision,2)
  assert.deepEqual((await read()).collections[0].ids,['c','d','e'])
  await edit(issue(changed,delta),409)
  await edit(withdraw(result),409)
  await edit(withdraw(next))
  assert.deepEqual(await read(),{version,collections:[]})
  assert.equal((await admin('/collections')).collections[0].status,'revoked')
  const {audit}=await admin('/state')
  assert.deepEqual(audit.filter(x=>x.action.startsWith('collection:')).map(x=>x.action),
    ['collection:revoke','collection:publish','collection:publish'])
})

test('conditions match exact scale and grade, OR within a field, AND between fields, with a real empty preview',async t=>{
  const {request,edit,read,admin}=await start(t)
  const grades=[['alpha','5-'],['alpha','6']]
  const body=request({conditions:{grades,routeTypes:['A','B'],areaIds:['a'],sectorIds:['s'],rockIds:['r']}})
  const preview=await edit(body)
  assert.deepEqual(preview.ids,['c','d'])
  await edit(issue(body,preview))
  assert.deepEqual((await admin('/collections')).collections[0].selection,body.selection)
  const changed=request({conditions:{grades,routeTypes:['B']}},1,1)
  const next=await edit(changed)
  assert.deepEqual(next.ids,['d'])
  assert.deepEqual(next.removed,['c'])
  assert.deepEqual((await edit(request({conditions:{grades:[[null,null]]}}))).ids,['f'])
  const empty=request({conditions:{grades:[['beta','5-']],routeTypes:['B']}},1,1)
  const zero=await edit(empty)
  assert.deepEqual(zero.ids,[])
  assert.equal(zero.delta,-2)
  await edit(issue(empty,zero),422)
  assert.deepEqual((await read()).collections[0].ids,['c','d'])
})

test('owner only, strict shape, no unpublished, hidden, forged, duplicate or unreviewed output',async t=>{
  const {staff,request,edit,read}=await start(t)
  const editor=(await staff('editor','editor','a')).call
  await editor('/collections',undefined,403)
  await editor('/collections',request(),403)
  for(const selection of [{ids:['s']},{ids:['hidden']},{ids:['bogus']},{ids:['c','c']},
    {ids:['d'],name:'unapproved'},{ids:['d'],conditions:{}},{conditions:{}},
    {conditions:{areaIds:['s']}},{conditions:{grades:['5-']}},{conditions:{routeTypes:['other']}},
    {conditions:{where:'name'}},{conditions:{rockIds:[]}}])
    await edit(request(selection),422)
  const body=request()
  const preview=await edit(body)
  const post=issue(body,preview)
  await edit({...post,reason:' '},422)
  await edit({...post,name:'unapproved'},422)
  await edit({...post,hash:'changed'},409)
  await edit({...post,selection:{ids:['c','d']}},409)
  await edit({...body,version:1},409)
  await editor('/collections',post,403)
  assert.deepEqual((await read()).collections,[])
  const result=await edit(post)
  await editor('/collections',withdraw(result),403)
})

test('changed proof, revoked ancestor rights and missing registry hide all IDs immediately and still permit revocation',async t=>{
  const {put,grants,request,edit,read,admin}=await start(t)
  const body=request()
  const proposal=issue(body,await edit(body))
  const changed=[{...grants[0],sourceVersion:'v2'},...grants.slice(1)]
  put(changed)
  await edit(proposal,409)
  put(grants)
  const result=await edit(proposal)
  for(const denied of [changed,[{...grants[0],approved:false},...grants.slice(1)],[]]){
    put(denied)
    assert.deepEqual((await read()).collections,[])
    assert.equal((await admin('/collections')).collections[0].status,'blocked')
  }
  await edit(body,422)
  await edit(withdraw(result))
  put(grants)
  assert.deepEqual((await read()).collections,[])
})

test('real editor to phone: ordering, revision preview, stale tap, offline removal and untouched presets',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,owner,read}=await start(t)
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const admin=await browser.newPage({viewport:{width:930,height:780}})
  const mobile=await browser.newPage({viewport:{width:360,height:790},isMobile:true,hasTouch:true})
  const errors=[]
  for(const p of [admin,mobile]){
    p.setDefaultTimeout(7500)
    p.on('pageerror',err=>errors.push(err.message))
  }
  const click=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).click()
  admin.on('dialog',d=>d.accept())
  await admin.goto(base+'/admin/')
  await admin.getByLabel('Jméno správce').fill('writer')
  await admin.getByLabel('Heslo').fill(owner.password)
  await admin.getByLabel('Jednorázový kód').fill(owner.newOtp())
  await click(admin,/Přihlásit se/)
  await click(admin,'Kolekce')
  for(const id of ['c','d']){
    await admin.getByLabel('Cesta do kolekce').selectOption(id)
    await click(admin,'Přidat cestu')
  }
  await click(admin,'Posunout T-D nahoru')
  await click(admin,'Připravit náhled')
  const preview=admin.getByLabel('Mobilní náhled')
  await preview.waitFor()
  assert.match(await preview.innerText(),/T-D[\s\S]+T-C/)
  assert.deepEqual((await read()).collections,[])
  const confirm=async(action,revision)=>{
    await admin.getByLabel('Důvod změny kolekce').fill('test')
    await click(admin,action)
    await admin.getByText('Kolekce 1 · revize '+revision,{exact:true}).waitFor()
  }
  await confirm('Vydat kolekci',1)
  assert.deepEqual((await read()).collections[0].ids,['d','c'])

  await mobile.goto(base+'/')
  await click(mobile,'Skály')
  await click(mobile,'Filtry')
  const sheet=mobile.getByRole('dialog')
  await sheet.getByPlaceholder('Název předvolby').fill('test')
  await click(sheet,'Uložit filtr jako předvolbu')
  await sheet.getByRole('button',{name:'test',exact:true}).waitFor()
  await click(sheet,'Zavřít')
  const presets=()=>mobile.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.endsWith('.presets')))
  const before=await presets()
  assert.ok(before.length)
  await click(mobile,'Redakční kolekce')
  await sheet.getByRole('button',{name:/T-D/}).waitFor()
  assert.match(await sheet.innerText(),/T-D[\s\S]+T-C/)
  await click(admin,'Upravit kolekci')
  await admin.getByLabel('Způsob výběru').selectOption('conditions')
  await admin.getByRole('checkbox',{name:'Typ lezení · A',exact:true}).check()
  await click(admin,'Připravit náhled')
  await preview.waitFor()
  assert.match(await preview.innerText(),/T-C[\s\S]+T-E/)
  assert.doesNotMatch(await preview.innerText(),/T-D/)
  await confirm('Vydat kolekci',2)
  await click(sheet,/T-D/)
  await sheet.getByRole('button',{name:/T-E/}).waitFor()
  assert.equal(await sheet.getByRole('button',{name:/T-D/}).count(),0)
  await click(sheet,/T-E/)
  await mobile.locator('main[data-route=e]').waitFor()
  await mobile.evaluate(()=>window.goBack())
  await click(mobile,'Redakční kolekce')
  await sheet.getByRole('button',{name:/T-E/}).waitFor()
  await mobile.route('**/api/v1/collections',r=>r.abort(),{times:1})
  await click(sheet,'Obnovit kolekce')
  await sheet.getByText(/Kolekce nelze ověřit/).waitFor()
  assert.equal(await sheet.getByRole('button',{name:/T-E/}).count(),0)
  await click(sheet,'Obnovit kolekce')
  await sheet.getByRole('button',{name:/T-E/}).waitFor()
  await mobile.context().setOffline(true)
  await sheet.waitFor({state:'hidden'})
  assert.equal(await mobile.getByRole('button',{name:'Redakční kolekce'}).count(),0)
  await mobile.context().setOffline(false)
  await click(mobile,'Redakční kolekce')
  await sheet.getByRole('button',{name:/T-E/}).waitFor()
  await confirm('Odvolat kolekci',3)
  await click(sheet,'Obnovit kolekce')
  await sheet.getByText('Žádné vydané kolekce.').waitFor()
  assert.equal(await sheet.getByRole('button',{name:/T-E/}).count(),0)
  assert.deepEqual(await presets(),before)
  assert.deepEqual(errors,[])
})

test('version lock survives resumption and new matching routes require explicit review',async t=>{
  const {put,grants,request,edit,read,admin,publish,version}=await start(t)
  const body=request({conditions:{routeTypes:['A']}})
  const before=await edit(body)
  await edit(issue(body,before))
  const extra={...route,id:'g',name:'T-G',routeType:'A'}
  put([...grants,approval(extra)])
  await publish(extra)
  assert.deepEqual((await read()).collections,[])
  await edit(body,409)
  const next={...body,id:1,revision:1,version:version+1}
  const after=await edit(next)
  assert.deepEqual(after.added,['g'])
  await edit(issue(next,after))
  assert.deepEqual((await read()).collections[0].ids,['c','e','g'])
  await admin('/packages',{action:'pause',version:version+1,reason:'test'})
  assert.deepEqual((await read()).collections,[])
  await admin('/packages',{action:'resume',version:version+2,reason:'test'})
  assert.deepEqual((await read()).collections,[])
})
