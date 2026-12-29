// Explicit, opt-in, single real view. Never called by CI. No screenshots or fixture storage.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {createServer} from '../server/main.mjs'

test('live ČÚZK · one view, terrain, offline reopening and erasure',{skip:process.env.RF_LIVE_MAP!=='1'},async t=>{
  const {chromium}=createRequire(import.meta.url)(process.env.RF_PLAYWRIGHT)
  const server=createServer({dbPath:':memory:'})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:360,height:720}})
  const errors=[]
  let requests=0
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{if(req.url().endsWith('/map'))requests++})
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await p.goto('http://127.0.0.1:'+server.address().port+'/')
  await click('Mapa ČR a terén')
  await p.getByPlaceholder('Sever').fill('50')
  await p.getByPlaceholder('Východ').fill('14,4')
  await p.getByRole('checkbox').check()
  assert.equal(requests,0)
  await click('Načíst výřez ČÚZK')
  await p.locator('canvas').waitFor({timeout:20000})
  const painted=()=>p.locator('canvas').evaluate(canvas=>canvas.toDataURL().length)
  const top=await painted()
  assert.ok(top>10000)
  await click('3D terén')
  assert.notEqual(await painted(),top)
  await click('Zpět na 2D')
  assert.equal(await painted(),top)
  await click('Uložit výřez do telefonu')
  await click('Zavřít')
  await p.reload()
  await p.context().setOffline(true)
  await click('Mapa ČR a terén')
  await click('Otevřít uložený výřez')
  await p.locator('canvas').waitFor()
  assert.equal(await painted(),top)
  await click('Upravit výřez')
  await click('Smazat výřez')
  assert.equal(await p.getByText('Otevřít uložený výřez').count(),0)
  assert.equal(requests,1)
  assert.deepEqual(errors,[])
})
