// Isolated synthetic fixtures only. No account on the phone and no external network.
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {createRequire} from 'node:module'
import {setup} from '../server/fixtures.mjs'
import {items,grant} from '../data-quality/tests/fixtures/synthetic.mjs'
import {digest} from '../data-quality/catalog.mjs'

test('anonymous phone: package suspension clears persistent copies, resumption preserves the local journal',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const registry=join(mkdtempSync(join(tmpdir(),'rf-qa-next-')),'registry.json')
  t.after(()=>rmSync(dirname(registry),{recursive:true,force:true}))
  writeFileSync(registry,'[]')
  const {base,staff}=await setup(t,undefined,{registry})
  const writer=(await staff('qa_author')).call
  const owner=(await staff('qa_checker')).call
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(7500)
  const unexpected=[]
  page.on('pageerror',e=>unexpected.push(e.message))
  await page.route('**/*',route=>{
    const request=route.request()
    const {origin,pathname}=new URL(request.url())
    if(origin!==base||request.method()!=='GET'||pathname.startsWith('/api/')&&pathname!=='/api/v1/sync'){
      unexpected.push(pathname)
      return route.abort()
    }
    return route.continue()
  })
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const count=n=>page.getByText(new RegExp(n+' povolených položek')).waitFor()
  const stored=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('rockfield-guide')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const req=db.transaction('copies').objectStore('copies').get(location.origin)
      req.onsuccess=()=>{db.close();resolve(req.result)}
      req.onerror=()=>{db.close();reject(req.error)}
    }
  }))
  await page.goto(base)
  await page.getByText('Katalog je prázdný').waitFor()
  await click('Deník')
  await click('+ Nový zápis')
  await page.getByPlaceholder('Poznámka').fill('qa-local-only')
  await click('Uložit do telefonu')
  const expiresAt=new Date(Date.now()+3600000).toISOString()
  const rows=items.map(({restrictions,...row})=>({...row,expiresAt}))
  writeFileSync(registry,JSON.stringify(rows.map(row=>({...grant,id:row.id,
    until:expiresAt,reviewer:'qa_checker',sha256:digest(row)}))))
  for(const row of rows){
    const item={...row,revision:0,proof:grant.evidence}
    const {id}=await writer('/drafts',{item,reason:'isolated test'})
    const path='/drafts/'+id+'/'
    await writer(path+'submit',{})
    await owner(path+'approve',{})
    await owner(path+'publish',{})
  }
  await click('Offline')
  await click('Aktualizovat')
  await count(4)
  assert.equal((await stored()).items.length,4)
  for(const [action,n] of [['pause',0],['resume',4]]){
    const {version}=await owner('/packages')
    await owner('/packages',{version,action,reason:'isolated test'})
    await click('Aktualizovat')
    await count(n)
    const copy=await stored()
    assert.equal(copy.items.length,n)
    assert.equal(copy.withdrawn,action==='pause')
    assert.deepEqual(copy.packs,{})
    assert.ok(!JSON.stringify(copy).includes(grant.evidence))
    assert.ok(!JSON.stringify(copy).includes('qa-local-only'))
    if(action==='pause'){
      assert.match(await page.locator('main').innerText(),/Vydání pozastaveno/)
      await page.context().setOffline(true)
      await page.getByText(/Bez spojení/).first().waitFor()
      await click('Skály')
      assert.match(await page.locator('main').innerText(),/Vydání pozastaveno/)
      assert.doesNotMatch(await page.locator('main').innerText(),/T-C/)
      await page.context().setOffline(false)
      await page.getByText('Katalog · '+copy.version,{exact:true}).waitFor()
      await click('Offline')
    }
  }
  await click('Skály')
  await page.locator('.line').filter({hasText:'T-C'}).first().waitFor()
  await click('Deník')
  await page.locator('.card').filter({hasText:'qa-local-only'}).waitFor()
  assert.deepEqual(unexpected,[])
})
