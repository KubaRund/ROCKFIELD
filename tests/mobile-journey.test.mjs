// Standalone browser test. Run with Node 24, Playwright and local Chrome.
// Set ROCKFIELD_SHOTS=1 to keep clean-state screenshots under .local/screens/.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { createRequire } from 'node:module'

const screens = join(import.meta.dirname, '..', '.local', 'screens')
const button = (context, name) => context.getByRole('button', { name, exact: typeof name === 'string' })
const tab = (page, name) => button(page.getByRole('navigation'), name).click()

async function checkLayout(page, label) {
  const problems = await page.evaluate(() => {
    const root = document.documentElement
    const visible = [...document.querySelectorAll('main,nav,dialog[open],button,summary,h1,h2,h3,label')]
      .filter(el => el.getClientRects().length)
    if (root.scrollWidth > root.clientWidth + 1) return ['document']
    return visible.filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => el.tagName + ' ' + el.innerText.slice(0, 40))
  })
  assert.deepEqual(problems, [], label + ' has clipped text or horizontal overflow')
  assert.equal(await page.locator('img,canvas,video,.pin,.rf-pin,.rf-points.grid').count(), 0, 'No invented media or locations')
  if (process.env.ROCKFIELD_SHOTS && process.env.ROCKFIELD_SHOTS !== '0') {
    await mkdir(screens, { recursive: true })
    await page.screenshot({path:join(screens, label + '.png'), animations:'disabled'})
  }
}

async function journey(browser, url, width, height) {
  const context = await browser.newContext({
    locale:'cs-CZ', viewport:{width, height}, deviceScaleFactor:2, isMobile:true, hasTouch:true
  })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    const errors = [], writes = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', req => {
      if (req.method() !== 'GET' || !req.url().startsWith(url)) writes.push(req.method() + ' ' + req.url())
    })
    const main = page.getByRole('main')
    const dialog = page.getByRole('dialog')
    const empty = main.getByRole('heading', { name:/katalog je prázdný|prázdný katalog|žádné skály|zatím tu nejsou/i })
    const shot = name => checkLayout(page, width + '-' + name)
    const response = page.waitForResponse(r => r.url().startsWith(url + 'api/v1/sync?'))
    await page.goto(url)
    assert.deepEqual((await (await response).json()).items, [])
    await empty.waitFor()
    assert.equal(await page.getByRole('navigation').getByRole('button').count(), 5)
    await shot('01-mapa')
    await tab(page, 'Skály')
    await empty.waitFor()
    await shot('02-skaly')
    await tab(page, 'Offline')
    assert.equal(await main.getByRole('checkbox', {name:'Skály v okolí'}).isChecked(), false)
    assert.equal(await main.getByRole('checkbox', {name:'Jen přes Wi-Fi'}).isChecked(), true)
    assert.equal(await button(main, 'Stáhnout výběr').isDisabled(), true)
    await shot('03-offline')
    await tab(page, 'Výjezd')
    await shot('04-vyjezd')
    await tab(page, 'Deník')
    await shot('05-denik')
    const backgrounds = new Set()
    for (const [label, name] of [['Břidlice','bridlice'],['Rukavice a slunce','slunce'],['Lesní světlo','svetlo']]) {
      await button(main, 'Profil a nastavení').click()
      await button(dialog, label).click()
      await shot('06-profil-' + name)
      await button(dialog, 'Zavřít').click()
      backgrounds.add(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor))
      await shot('07-denik-' + name)
    }
    assert.equal(backgrounds.size, 3, 'Switching themes must visibly change the background')

    await button(page, /Nový zápis/).click()
    await shot('08-zapis')
    const note = 'Interní kontrola místního zápisu'
    await dialog.getByPlaceholder('Poznámka').fill(note)
    await button(dialog, 'Uložit do telefonu').click()
    await main.getByText('Bez data', {exact:true}).waitFor()
    assert.match(await main.innerText(), new RegExp(note))
    await tab(page, 'Výjezd')
    const task = 'Ověřit uložení úkolu'
    await main.getByPlaceholder('Úkol', {exact:true}).fill(task)
    await button(main, 'Přidat úkol').click()
    const done = main.getByRole('checkbox', {name:task})
    await done.click()
    assert.equal(await done.isChecked(), true)
    await page.reload()
    await empty.waitFor()
    await tab(page, 'Výjezd')
    assert.equal(await done.isChecked(), true)
    await tab(page, 'Deník')
    assert.match(await main.innerText(), new RegExp(note))
    await main.getByText('Bez data', {exact:true}).waitFor()
    assert.deepEqual(writes, [], 'Private notes and tasks must stay on the device')
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}

test('Public mobile entry with an empty catalogue and no account', {skip:!process.env.RF_PLAYWRIGHT}, async t => {
  const { chromium } = createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const {createServer} = await import('../server/main.mjs')
  const server = createServer({dbPath:':memory:'})
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  const browser = await chromium.launch({executablePath:process.env.RF_CHROME, args:['--disable-background-networking']})
  t.after(() => browser.close())
  for (const [width, height] of [[390,844],[320,640]]) {
    await t.test(width + ' × ' + height, () => journey(browser, url, width, height))
  }
})
