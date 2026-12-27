// Internal automated fixtures. No seeded catalogue, coordinates or media in APK.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const test = require('node:test')
const {createServer} = require('../server/main.mjs')

const rights={online:true,offline:true,print:true,share:false}
const checkedAt='2020-02-19T00:00:00Z'
const base={demo:false,verified:true,name:'TEST',checkedAt,source:'Internal test only',revision:1,rights}
const rows=[
  {...base,id:'a',kind:'area',parentId:null},
  {...base,id:'b',kind:'sector',parentId:'a'},
  {...base,id:'c',kind:'rock',parentId:'b',name:'TEST skála',lat:0,lon:0,visibility:'exact'},
  {...base,id:'d',kind:'route',parentId:'c',name:'TEST Žluťoučký',grade:'6+',scale:'TEST',gradeOrder:['6','6+'],
    restrictions:[{text:'TEST: omezení',conflict:true,source:'TEST',verified:false}]},
  {...base,id:'e',kind:'route',parentId:'c',name:'TEST druhá',grade:'6',scale:'TEST',gradeOrder:['6','6+']}
]

test('real entry · search, route, rights, back, filters, viewport, status and updated catalogue',async t=>{
  const server=createServer({dbPath:':memory:'})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  p.setDefaultTimeout(3500)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  // Only the API delta is injected. Real production HTML, CSS, JS and routing.
  let version=1
  await p.route('**/api/v1/sync?*',route=>route.fulfill({json:{version,items:rows,deleted:[]}}))
  const button=(name,root=p)=>root.getByRole('button',{name,exact:typeof name==='string'})
  await p.goto('http://127.0.0.1:'+server.address().port+'/')
  await button('TEST skála').waitFor()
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
  version++
  await p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await p.getByRole('heading',{name:'TEST nová verze'}).waitFor()
  await p.setViewportSize({width:320,height:680})
  await p.evaluate(()=>document.documentElement.style.fontSize='150%')
  assert.equal(await p.locator('main').evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
  assert.deepEqual(errors,[])
})
