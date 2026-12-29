// Isolated synthetic browser fixtures. Nothing is written to a user's database or a release.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {setup} from '../server/fixtures.mjs'

test('owner edits the selected search result and reconciles a changed parent without losing private children',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,staff,client}=await setup(t,[])
  const owner=await staff('test_owner')
  const review=(await staff('test_reviewer')).call
  const reason='Automatická zkouška'
  const item=(kind,id,parentId,name)=>({
    id,kind,name,parentId,revision:0,source:'Testovací citace',proof:'Testovací doklad',
    checkedAt:'2020-03-01T10:00:00Z',expiresAt:'2099-01-01T00:00:00Z',
    verified:true,demo:false,rights:{online:true,offline:false,print:false,share:false}
  })
  const publish=async entry=>{
    const {id}=await owner.call('/drafts',{item:entry,reason})
    const path='/drafts/'+id+'/'
    await owner.call(path+'submit',{})
    await review(path+'approve',{})
    await review(path+'publish',{})
  }
  const save=entry=>owner.call('/workspace',{item:entry,version:0,reason})
  const copies=async()=>new Map((await owner.call('/workspace')).items.map(r=>[r.item.id,r]))
  const area=item('area','A',null,'Test oblast')
  const first=item('sector','S1','A','Test sektor 1')
  const second=item('sector','S2','A','Test sektor 2')
  await save(area)
  for(const entry of [area,first,second])await publish(entry)
  await save({...first,revision:1,name:'Výběr 1'})
  await save({...second,revision:1,name:'Výběr 2'})
  await save(item('rock','K','S2','Test skála'))
  await save(item('route','C','K','Test cesta'))
  const initial=await copies()
  assert.equal(initial.get('A').published,true)

  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1440,height:920}})
  page.setDefaultTimeout(15000)
  const errors=[],dialogs=[]
  let cancelConfirmation=false
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>{
    dialogs.push(d.type())
    if(cancelConfirmation&&d.type()==='confirm')return d.dismiss()
    return d.type()==='prompt'?d.accept(reason):d.accept()
  })
  const field=name=>page.getByLabel(name,{exact:true})
  const button=name=>page.getByRole('button',{name,exact:true})
  const tree=page.locator('.tree button')
  const post=async(path,label)=>{
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.url()===base+'/api/v1/admin'+path&&r.request().method()==='POST'),
      button(label).click()
    ])
    assert.equal(response.status(),200,await response.text())
    return response.request().postDataJSON()
  }
  await page.goto(base+'/admin/')
  await field('Jméno správce').fill('test_owner')
  await field('Heslo').fill(owner.password)
  await field('Jednorázový kód').fill(owner.newOtp())
  await page.getByRole('button',{name:'Přihlásit se'}).click()
  await button('Pracovní katalog').click()
  await field('Hledat').fill('vyber')
  await field('Hledat').press('Enter')
  assert.equal(await tree.count(),2)
  await tree.nth(1).click()
  assert.equal(await field('Název').inputValue(),'Výběr 2')
  await field('Název').fill('Výběr 2 upravený')
  const edit=await post('/workspace','Uložit rozpracované')
  assert.equal(edit.item.id,'S2')
  await tree.filter({hasText:'Výběr 2 upravený'}).waitFor()
  const before=await copies()
  assert.deepEqual(before.get('S1'),initial.get('S1'))
  assert.equal(before.get('S2').item.name,'Výběr 2 upravený')

  // The earlier publication still has its working copy when a new release supersedes it.
  await publish({...area,revision:1,name:'Aktuální oblast'})
  const stale=await copies()
  assert.equal(stale.get('A').reconcileRevision,2)
  assert.equal(stale.get('C').stale,true)
  await button('↻ Obnovit').click()
  await tree.filter({hasText:'Test oblast'}).click()
  const reconcile='Převzít vydanou verzi a zachovat potomky'
  cancelConfirmation=true
  dialogs.length=0
  await button(reconcile).click()
  assert.deepEqual(dialogs,['confirm'])
  assert.deepEqual(await copies(),stale)
  cancelConfirmation=false
  dialogs.length=0
  const request=await post('/workspace/remove',reconcile)
  assert.deepEqual(dialogs,['confirm','prompt'])
  assert.equal(request.reason,reason)
  assert.equal(request.id,'A')
  assert.equal(request.version,initial.get('A').version)
  assert.equal(request.reconcileRevision,2)
  await tree.filter({hasText:'Aktuální oblast'}).waitFor()
  const after=await copies()
  assert.ok(!after.has('A'))
  for(const id of ['S1','S2','K','C']){
    assert.deepEqual(after.get(id).item,before.get(id).item)
    assert.equal(after.get(id).stale,false)
  }
  await tree.filter({hasText:'Test cesta'}).click()
  await field('Název').fill('Upravená cesta')
  await post('/workspace','Uložit rozpracované')
  assert.equal((await copies()).get('C').item.name,'Upravená cesta')
  const released=(await client()('/sync')).items
  assert.equal(released.length,3)
  assert.equal(released.find(i=>i.id==='S2').name,second.name)
  assert.deepEqual(errors,[])
})
