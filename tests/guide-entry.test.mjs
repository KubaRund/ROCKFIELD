// Internal automated fixtures. No seeded catalogue, coordinates or media in APK.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from '../server/main.mjs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const rights={online:true,offline:true,print:true,share:false}
const checkedAt='2020-02-19T00:00:00Z'
const expiresAt=new Date(Date.now()+86400000).toISOString()
const base={demo:false,verified:true,name:'TEST',checkedAt,expiresAt,source:'Internal test only',revision:1,rights}
const testRows=()=>[
  {...base,id:'a',kind:'area',parentId:null,rights:{...rights,share:true}},
  {...base,id:'b',kind:'sector',parentId:'a',rights:{...rights,share:true}},
  {...base,id:'c',kind:'rock',parentId:'b',name:'TEST skála',lat:0,lon:0,visibility:'exact',rights:{...rights,share:true}},
  {...base,id:'d',kind:'route',parentId:'c',name:'TEST Žluťoučký',grade:'6+',scale:'TEST',gradeOrder:['6','6+'],
    protection:'TEST sporné jištění',restrictions:[{text:'TEST: omezení',conflict:true,source:'TEST',verified:false}]},
  {...base,id:'e',kind:'route',parentId:'c',name:'TEST druhá',grade:'6',scale:'TEST',gradeOrder:['6','6+'],
    protection:'TEST aktuální jištění',rights:{...rights,offline:false,share:true}}
]

// Build a real offline envelope for each in-memory API response. Never skip
// the mobile verifier. The online-only route must not be in the local copy.
function envelope(version, rows) {
  const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
  const items=rows.filter(row=>row.rights.offline).sort((a,b)=>a.id.localeCompare(b.id))
  const sync={version,items,deleted:[]}
  const manifest={schema:1,use:'offline',baseVersion:0,generatedAt:new Date().toISOString(),
    reviewAt:expiresAt,syncHash:hash(sync),targetHash:hash({version,items})}
  return {manifest,sync}
}

test('mobile entry · internal API fixtures only',{skip:!process.env.RF_PLAYWRIGHT},async t=>{
  const {chromium}=createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const server=createServer({dbPath:':memory:'})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const browser=await chromium.launch({executablePath:process.env.RF_CHROME,headless:true})
  t.after(()=>browser.close())
  const scenario=(name,run)=>t.test(name,async sub=>{
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
    sub.after(()=>p.close())
    p.setDefaultTimeout(3500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const rows=testRows()
    let version=1
    await p.route('**/api/v1/sync?*',route=>{
      const since=Number(new URL(route.request().url()).searchParams.get('since'))
      const items=rows.filter(r=>r.revision>since)
      return route.fulfill({json:{version,items,deleted:[],offline:envelope(version,rows)}})
    })
    const button=(name,root=p)=>root.getByRole('button',{name,exact:typeof name==='string'})
    await p.goto('http://127.0.0.1:'+server.address().port+'/')
    await button('TEST skála').waitFor()
    const refresh=async()=>p.evaluate(async()=>{
      const {refreshGuide}=await import('./offline.mjs')
      window.dispatchEvent(new Event('online'))
      // Join this very refresh, including verification and the IndexedDB commit.
      await refreshGuide()
    })
    await run({p,button,rows,refresh,publish:row=>{row.revision=++version}})
    assert.deepEqual(errors,[])
  })

  await scenario('real entry · search, route, rights, back, filters, viewport, status and updated catalogue',async({p,button,rows,refresh,publish})=>{
  await button('Vrstvy').click()
  await button('Zobrazit mřížku').click()
  await p.locator('.rf-points.grid').waitFor()
  await button('Přiblížit').click()
  await button('Rozbalit seznam ↑').click()
  await button('Sbalit seznam ↓').click()
  await button('Hledat zde').click()
  await button('Celý seznam').click()
  await button('Filtry').click()
  await button('TEST 6+').click()
  await button(/Zobrazit · 1/).click()
  assert.equal(await p.getByText('TEST druhá',{exact:true}).count(),0)
  await button(/^6\+ .*TEST Žluťoučký/).click()
  await p.getByRole('heading',{name:'TEST Žluťoučký'}).waitFor()
  assert.equal(await p.locator('main img, main canvas').count(),0)
  assert.match(await p.locator('main').innerText(),/Neověřeno/)
  assert.match(await p.locator('main').innerText(),/TEST: omezení/)
  assert.match(await p.locator('main').innerText(),/Bez údaje/)
  assert.equal(await p.locator('nav [aria-current=page]').count(),1)
  await button(/Zpět/).click()
  assert.equal(await p.getByText('TEST druhá',{exact:true}).count(),0)
  await button(/Hledat oblast/).click()
  await p.getByRole('searchbox').fill('zlutoucky')
  await button(/TEST Žluťoučký TEST skála/,p.getByRole('dialog')).click()
  await p.getByRole('heading',{name:'TEST Žluťoučký'}).waitFor()
  rows[3].name='TEST nová verze'
  publish(rows[3])
  await refresh()
  await p.getByRole('heading',{name:'TEST nová verze'}).waitFor()
  await p.setViewportSize({width:320,height:680})
  await p.evaluate(()=>document.documentElement.style.fontSize='150%')
  assert.equal(await p.locator('main').evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
  })

  await scenario('F17 preserves an unavailable grade and explains why a saved filter is empty',async({p,button,rows,publish,refresh})=>{
    await button('Skály').click()
    await button('Filtry').click()
    await button('TEST 6+').click()
    await p.getByPlaceholder('Název předvolby').fill('TEST dřívější stupeň')
    await button('Uložit filtr jako předvolbu').click()
    await button('Vymazat',p.getByRole('dialog')).click()
    rows[3].grade='6'
    publish(rows[3])
    await refresh()
    await button('Filtry').click()
    await button('TEST dřívější stupeň').click()
    assert.match(await p.locator('main').innerText(),/Nedostupné podmínky · TEST 6\+/)
    assert.match(await p.locator('main').innerText(),/Žádné výsledky/)
  })

  await scenario('F07, F31–33 show provenance by level and version numbers for the last change',async({p,button,rows,publish,refresh})=>{
    rows[1].source='TEST pouze sektor'
    rows[1].approach='TEST začátek'
    publish(rows[1])
    await refresh()
    await button('Skály').click()
    await button(/^6 .*TEST druhá/).click()
    await p.getByText('Výchozí místo',{exact:true}).click()
    await p.getByText('Změny v katalogu',{exact:true}).click()
    const text=await p.locator('main').innerText()
    assert.match(text,/TEST začátek/)
    assert.match(text,/TEST pouze sektor/)
    assert.match(text,/Vydání 1 → 2/)
    assert.match(text,/Výchozí místo/)
  })

  await scenario('restriction overview respects the filtered chain and never treats missing data as permission',async({p,button,rows,publish,refresh})=>{
    rows[0].restrictions=[{text:'TEST přístup',source:'TEST zdroj',verified:true,conflict:false,
      from:checkedAt,until:expiresAt,checkedAt,reviewAt:expiresAt}]
    publish(rows[0])
    await refresh()
    await button('Skály').click()
    const dialog=p.getByRole('dialog')
    await button('Přehled omezení').click()
    const overview=await dialog.innerText()
    assert.match(overview,/TEST přístup/)
    assert.match(overview,/TEST zdroj/)
    assert.match(overview,/Doložené omezení/)
    assert.match(overview,/rozpor/)
    assert.match(overview,/Neověřeno/)
    await button('Zavřít',dialog).click()
    await button('Filtry').click()
    await button('TEST 6').click()
    await button(/Zobrazit · 1/).click()
    await button('Přehled omezení').click()
    assert.doesNotMatch(await dialog.innerText(),/TEST: omezení/)
    await p.evaluate(()=>window.dispatchEvent(new Event('offline')))
    await button('Přehled omezení').click()
    assert.doesNotMatch(await dialog.innerText(),/Doložené omezení/)
  })

  await scenario('disconnect during a pending sync cannot restore an online-only row',async({p,button})=>{
    await button('Skály').click()
    await p.getByText('TEST druhá',{exact:false}).first().waitFor()
    await p.route('**/api/v1/sync?*',async route=>{
      await p.evaluate(()=>window.dispatchEvent(new Event('offline')))
      await route.fallback()
    })
    await p.evaluate(async()=>{
      const {refreshGuide}=await import('./offline.mjs')
      window.dispatchEvent(new Event('online'))
      await refreshGuide()
    })
    assert.equal(await p.evaluate(async()=>(await import('./offline.mjs')).loadGuide().online),false)
    assert.doesNotMatch(await p.locator('main').innerText(),/TEST druhá/)
  })

  await scenario('unavailable values disappear from saved and active filters without widening results',async({p,button,rows,publish,refresh})=>{
    const row=rows[4]
    row.attributes=[{source:row.source,verified:true,checkedAt,definition:{
      id:'test',revision:1,kind:'route',filter:true,label:'TEST'},value:'TEST online'}]
    publish(row)
    await refresh()
    await button('Skály').click()
    await button('Filtry').click()
    await button('TEST online').click()
    await p.getByPlaceholder('Název předvolby').fill('TEST uložené')
    await button('Uložit filtr jako předvolbu').click()
    await button('TEST uložené').waitFor()
    await button(/Zobrazit · 1/).click()
    await p.context().setOffline(true)
    await p.getByText('Nedostupná podmínka ×').waitFor()
    assert.doesNotMatch(await p.locator('main').innerText(),/TEST online/)
    await button('Vymazat').click()
    await button('Filtry').click()
    await button('TEST uložené').click()
    await p.getByText('Nedostupná podmínka ×').waitFor()
    assert.match(await p.locator('main').innerText(),/Žádné výsledky/)
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('TEST online')),false)
    await button('Nedostupná podmínka ×').click()
    assert.match(await p.locator('main').innerText(),/Žluťoučký/)
  })

  await scenario('comparison hides disputed protection but keeps current values',async({p,button})=>{
    await button('Skály').click()
    await button('Porovnat').click()
    for (const name of ['TEST Žluťoučký','TEST druhá']) {
      await p.getByRole('checkbox',{name:'Vybrat '+name}).check()
    }
    const comparison=await p.getByRole('main').innerText()
    assert.match(comparison,/TEST aktuální jištění/)
    assert.doesNotMatch(comparison,/TEST sporné jištění/)
    assert.match(comparison,/Jištění\s+Neověřeno/)
  })

  await scenario('closing a field report keeps the trip picker usable',async({p,button})=>{
    await button('Výjezd').click()
    const pick=p.getByRole('main').getByRole('combobox',{name:'Cesta do plánu'})
    await pick.selectOption({label:'TEST druhá'})
    await button('Hlášení').click()
    await button('Zavřít',p.getByRole('dialog')).click()
    assert.equal(await pick.count(),1)
    assert.equal(await pick.inputValue(),'e')
    await button('Přidat').click()
    await button('TEST druhá').waitFor()
  })

  await scenario('disconnect invalidates a preview containing online-only data',async({p,button})=>{
    await button('Výjezd').click()
    await p.getByRole('combobox',{name:'Cesta do plánu'}).selectOption({label:'TEST druhá'})
    await button('Přidat').click()
    await button('Náhled sdílení').click()
    await button('Náhled').click()
    const dialog=p.getByRole('dialog')
    assert.match(await dialog.innerText(),/TEST druhá/)
    await p.evaluate(()=>window.dispatchEvent(new Event('offline')))
    assert.equal(await button('Sdílet',dialog).isVisible(),false)
    assert.doesNotMatch(await p.locator('body').innerText(),/TEST druhá/)
  })

  await scenario('F02 fixed caution, F06 clear and disable history, F12 local return point',async({p,button})=>{
    const sheet=p.locator('.rf-sheet')
    assert.equal(await sheet.locator(':scope > .warning').count(),1)
    await button('Rozbalit seznam ↑').click()
    await sheet.locator('.results').evaluate(el=>el.scrollTop=el.scrollHeight)
    assert.equal(await sheet.locator(':scope > .warning').isVisible(),true)
    await button('Celý seznam').click()
    const recent=()=>p.getByRole('dialog').getByRole('button',{name:'TEST druhá',exact:true}).count()
    for(const n of [1,0]){
      await button(/^6 .*TEST druhá/).click()
      await button(/Zpět/).click()
      await button(/Hledat oblast/).click()
      assert.equal(await recent(),n)
      if(n){
        await button('Vymazat historii').click()
        await button('Vypnout historii').click()
      }
      await button('Zavřít').click()
    }
    await p.context().grantPermissions(['geolocation'])
    await p.context().setGeolocation({latitude:0,longitude:0})
    const writes=[]
    p.on('request',req=>{if(req.method()!=='GET')writes.push(req.method())})
    await button('Offline').click()
    await button('Připnout mou polohu').click()
    await p.getByText('0.00000 / 0.00000').waitFor()
    await button('Smazat bod').click()
    await p.getByText(/Bez bodu/).waitFor()
    assert.deepEqual(writes,[])
  })

  await scenario('independently published area without a route retains attribution and unknown access',async({p,button,rows,publish,refresh})=>{
    const area={...base,id:'g',kind:'area',name:'TEST Samostatná',parentId:null,source:'TEST approved title'}
    rows.push(area)
    publish(area)
    await refresh()
    await button('Skály').click()
    await button('TEST Samostatná').click()
    assert.match(await p.locator('main').innerText(),/TEST approved title/)
    assert.match(await p.locator('main').innerText(),/Přístup a omezení neověřeny/)
    assert.match(await p.locator('main').innerText(),/Bez vydaných cest/)
    assert.equal(await p.locator('.rf-rock').count(),0)
  })

  await scenario('grade choice is announced and retains keyboard focus',async({p,button})=>{
    await button('Skály').click()
    await button('Filtry').click()
    const grade=button('TEST 6+',p.getByRole('dialog'))
    await grade.focus()
    for (const selected of [true,false]) {
      await p.keyboard.press('Enter')
      assert.equal(await grade.getAttribute('aria-pressed'),String(selected))
      assert.ok(await grade.evaluate(el=>document.activeElement===el))
    }
  })

  await scenario('same-version refresh preserves the expanded approach',async({p,button,refresh})=>{
    await button('Skály').click()
    await button(/^6\+ .*TEST Žluťoučký/).click()
    const access=p.getByText('Přístup',{exact:true})
    await access.click()
    assert.ok(await access.evaluate(node=>node.closest('details').open))
    await refresh()
    assert.ok(await access.evaluate(node=>node.closest('details').open))
  })
})
