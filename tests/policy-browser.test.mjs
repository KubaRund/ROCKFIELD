// Strict server, isolated SQLite and an out-of-band simulated registry.
// The only inputs here are synthetic test fixtures. No network except loopback.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'
import {setup} from '../server/fixtures.mjs'
import {reviewPayload} from '../admin/form.mjs'
import {loadGuide,merge,permitted,verifyOffline} from '../mobile/offline.mjs'

async function policyServer(t) {
  const dir=mkdtempSync(join(tmpdir(),'rf-policy-ui-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const registry=join(dir,'private.json')
  const {client,staff,base}=await setup(t,undefined,{registry})
  const author=await staff('policy_author')
  const reviewer=await staff('policy_checker')
  const read=client()
  assert.equal((await author.call('/state')).restricted,true)
  const first=await read('/sync?since=0&lite=1')
  assert.deepEqual(first.items,[])
  await verifyOffline(merge(loadGuide(),first),first.offline)
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const records=items.map(x=>({...x,expiresAt,revision:0,proof:grant.evidence}))
  // Only test non-sensitive fields. Expired rule examples are not part of this fixture.
  delete records.at(-1).restrictions
  const approvals=records.map(x=>({...grant,id:x.id,reviewer:'policy_checker',
    sha256:digest(reviewPayload(x,records)),until:expiresAt}))
  const update=entries=>writeFileSync(registry,JSON.stringify(entries))
  update(approvals)
  async function publish(){
    for (const item of records) {
      const {id}=await author.call('/drafts',{item,reason:'automated policy integration'})
      const path='/drafts/'+id+'/'
      await author.call(path+'submit',{})
      await author.call(path+'approve',{},403)
      await reviewer.call(path+'approve',{})
      await reviewer.call(path+'publish',{})
    }
  }
  return {author,reviewer,read,base,publish,first,records,update,
    revoke:()=>update(approvals.map(g=>g.id==='c'?{...g,approved:false}:g))}
}

test('D05: pre-approved text hierarchy reaches mobile, registry withdrawal clears the same version',async t=>{
  const {base,author,read,publish,first,records,revoke}=await policyServer(t)
  const denied={...records[2],photos:[{id:'blocked'}]}
  await author.call('/drafts',{item:denied,reason:'test'},403)
  await author.call('/import',{items:records},403)
  await author.call('/export',{ids:['a']},403)
  assert.equal((await fetch(base+'/private.json')).status,404)
  await publish()
  const delta=await read('/sync?since='+first.version+'&lite=1')
  const snapshot=merge(merge(loadGuide(),first),delta)
  await verifyOffline(snapshot,delta.offline)
  assert.deepEqual(permitted(snapshot).items.map(x=>x.id).sort(),['a','c','r','s'])
  assert.ok(snapshot.items.every(x=>!x.photos?.length&&!x.proof&&!x.rights.share&&!x.rights.print))
  assert.ok(!JSON.stringify(delta).includes(grant.evidence))
  assert.equal((await read('/items/c')).name,records.at(-1).name)
  revoke()
  await read('/items/c',undefined,404)
  const withdrawn=await read('/sync?since='+snapshot.version)
  assert.equal(withdrawn.withdrawn,true)
  assert.equal(withdrawn.version,snapshot.version)
  const empty=merge(snapshot,withdrawn)
  await verifyOffline(empty,withdrawn.offline)
  assert.deepEqual(empty.items,[])
})

test('strict browser controls and verified mobile publication from an empty guide',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {author,base,publish,revoke}=await policyServer(t)
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const admin=await browser.newPage()
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  for(const p of [admin,mobile]){
    p.setDefaultTimeout(7500)
    p.on('pageerror',e=>errors.push(e.message))
  }
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  await admin.goto(base+'/admin/')
  await admin.getByLabel('Jméno správce').fill('policy_author')
  await admin.getByLabel('Heslo').fill(author.password)
  await admin.getByLabel('Jednorázový kód').fill(author.newOtp())
  await admin.getByRole('button',{name:'Přihlásit se'}).click()
  await click(admin,'Fotky a topo')
  await admin.getByText(/Registr schvaluje pouze textová data/).waitFor()
  assert.equal(await admin.locator('input[type=file]').count(),0)
  await click(admin,'Export')
  await admin.getByText(/Export není povolen/).waitFor()
  await click(admin,'Import')
  await admin.getByText(/místní náhled CSV/).waitFor()
  assert.equal(await admin.getByRole('button',{name:'Vytvořit vybrané návrhy'}).count(),0)
  await mobile.goto(base)
  await mobile.getByText('Katalog je prázdný').waitFor()
  await publish()
  await click(mobile,'Obnovit katalog')
  await mobile.getByText('Bez ověřených souřadnic',{exact:true}).waitFor()
  await click(mobile,'Skály')
  await mobile.locator('.line').filter({hasText:'T-C'}).first().click()
  await mobile.getByRole('heading',{name:'T-C'}).waitFor()
  assert.equal(await mobile.locator('main img').count(),0)
  assert.equal(await mobile.getByRole('button',{name:'Tisk'}).count(),0)
  await mobile.context().setOffline(true)
  await mobile.getByText(/Bez spojení/).first().waitFor()
  await mobile.getByRole('heading',{name:'T-C'}).waitFor()
  await mobile.getByText('Přístup a omezení neověřeny').waitFor()
  revoke()
  await mobile.context().setOffline(false)
  await mobile.getByText(/Položka již není dostupná/).waitFor()
  await mobile.reload()
  await mobile.getByText('Katalog je prázdný').waitFor()
  assert.deepEqual(errors,[])
})

test('D05: the exact JSON previewed by a second editor can be approved externally and published',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {base,author,reviewer,read,update}=await policyServer(t)
  update([])
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
  async function login(name,operator,width){
    const page=await browser.newPage({viewport:{width,height:900}})
    page.setDefaultTimeout(7500)
    page.on('dialog',d=>d.type()==='prompt'?d.accept('QA'):d.accept())
    await page.goto(base+'/admin/')
    await page.getByLabel('Jméno správce').fill(name)
    await page.getByLabel('Heslo').fill(operator.password)
    await page.getByLabel('Jednorázový kód').fill(operator.newOtp())
    await page.getByRole('button',{name:'Přihlásit se'}).click()
    return page
  }
  const editor=await login('policy_author',author,1400)
  await click(editor,'＋ Přidat položku')
  await editor.getByLabel('Název',{exact:true}).fill('T-UI')
  await editor.getByLabel('Veřejná citace').fill(grant.source)
  await editor.getByLabel('Kontrola (UTC)').fill(grant.checkedAt.slice(0,16))
  await editor.getByLabel('Expirace (UTC)').fill(new Date(Date.now()+3600000).toISOString().slice(0,16))
  await editor.getByLabel('Zobrazení',{exact:true}).check()
  await editor.getByLabel('Offline',{exact:true}).check()
  await editor.getByLabel('Odkaz na doklad').fill(grant.evidence)
  await editor.getByLabel('Původ a oprávnění').check()
  await click(editor,'Uložit návrh')
  await click(editor,'Předat ke kontrole')
  await editor.getByText('V kontrole',{exact:true}).first().waitFor()
  const review=await login('policy_checker',reviewer,390)
  await click(review,'V kontrole')
  await click(review,'Schválit')
  await review.getByRole('button',{name:'Vydat',exact:true}).waitFor()
  await review.getByText('JSON pro nezávislou kontrolu').click()
  const payload=JSON.parse(await review.locator('#release-preview details code').textContent())
  assert.equal(payload.proof,undefined)
  assert.equal(payload.revision,1)
  async function publish(){
    const response=review.waitForResponse(r=>r.url().endsWith('/publish'))
    await click(review,'Vydat')
    return (await response).status()
  }
  assert.equal(await publish(),422)
  assert.deepEqual((await read('/sync')).items,[])
  update([{...grant,id:payload.id,scope:payload.id,reviewer:'policy_checker',
    sha256:digest(payload),until:payload.expiresAt}])
  assert.equal(await publish(),200)
  const snapshot=await read('/sync?since=0&lite=1')
  assert.deepEqual(snapshot.items,[payload])
  await verifyOffline(merge(loadGuide(),snapshot),snapshot.offline)
})
