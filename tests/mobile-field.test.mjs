// Synthetic restriction fixtures. Never packaged with the guide.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isCurrent} from '../mobile/visibility.mjs'
const checkedAt='2020-01-01T00:00:00Z',now=Date.parse('2026-01-01')
const record={id:'a',kind:'area',name:'A',demo:false,verified:true,checkedAt,source:'test',rights:{online:true},revision:1,parentId:null}
const rule={text:'test',source:'test',checkedAt,verified:true,from:checkedAt,until:'2027-01-01',reviewAt:'2026-01-06'}
test('field notices never imply open access and flag stale or conflicting restrictions even alongside verified rules',()=>{
  const area={...record,restrictions:[rule]}
  assert.equal(isCurrent([area],true,now),true)
  for(const partial of [{reviewAt:checkedAt},{verified:false},{source:''},{checkedAt:'invalid'},{conflict:true}]){
    const chain=[area,{...area,restrictions:[{...rule,...partial}]}]
    assert.equal(isCurrent(chain,true,now),false)
  }
})
test('field shortcut toggles larger controls, keeps the previous theme and survives navigation',
  {skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {setup}=await import('../server/fixtures.mjs')
  const {resolve}=await import('node:path')
  const {createRequire}=await import('node:module')
  const {base}=await setup(t,null)
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(4000)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(base)
  await click('Deník')
  await click('Profil a nastavení')
  await click('Břidlice')
  await click('Zavřít')
  const target=page.getByRole('button',{name:'+ Nový zápis'})
  const size=(await target.boundingBox()).height
  await click('Zapnout režim v terénu')
  assert.ok((await target.boundingBox()).height>size)
  await page.reload()
  await click('Offline')
  assert.equal(await page.locator('body').getAttribute('data-theme'),'sun')
  assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
  await click('Vypnout režim v terénu')
  assert.equal(await page.locator('body').getAttribute('data-theme'),'night')
})
