import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { availablePhotos, verifiedLines, viewport } from '../mobile/topo.mjs'

// Pouze interní testovací data, nesmějí být součástí APK ani veřejného katalogu.
const rights = { online: true, offline: true, print: false, share: false }
const verified = { rights, demo: false, verified: true, source: 'Soukromý test č. 31', checkedAt: '2021-01-02T03:04:05Z' }
const points = [[0, 0.9], [0.25, 0.2], [0.3, 0]]
const line = { verified: true, routeId: 'mlha', points }
const photo = {
  verified: true, rights, id: 'sun', lines: [line], author: 'ROCKFIELD', license: 'CC BY 4.0',
  alt: 'Ilustrační pohled',
  src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='
}
const rock = { id: 'vez', kind: 'rock', name: 'Test skály', ...verified, photos: [photo] }
const route = { id: 'mlha', name: 'Test A', kind: 'route', parentId: 'vez', ...verified }

test('Foto vyžaduje oprávnění skály i snímku pro aktuální režim', () => {
  const local = { ...rock, photos: [{ ...photo, rights: { online: true } }] }
  assert.deepEqual(availablePhotos(local), local.photos)
  assert.deepEqual(availablePhotos(local, true), [])
  assert.deepEqual(availablePhotos({ ...rock, rights: { offline: false } }, true), [])
  assert.deepEqual(availablePhotos({ ...rock, demo: true }), [])
  assert.deepEqual(availablePhotos({ ...rock, photos: [null, { ...photo, rights: {} }] }), [])
})

test('Ověření se nepřenáší ze skály na snímek, cestu ani zákres', () => {
  const invalidFlags = [{ demo: true }, { synthetic: true }, { verified: undefined }, { verified: 'true' }]
  for (const invalid of invalidFlags) {
    assert.deepEqual(availablePhotos({ ...rock, photos: [{ ...photo, ...invalid }] }), [])
    assert.deepEqual(verifiedLines({ ...photo, lines: [{ ...line, ...invalid }] }, rock, [route]), [])
  }
  for (const invalid of [...invalidFlags, { demo: undefined }, { source: ' ' }, { source: 'DEMO' },
    { rights: undefined }, { checkedAt: undefined }, { checkedAt: '3040-12-05' }, { expiresAt: '2021-01-03' }]) {
    assert.deepEqual(availablePhotos({ ...rock, ...invalid }), [])
    assert.deepEqual(verifiedLines(photo, rock, [{ ...route, ...invalid }]), [])
  }
  for (const invalid of [{ author: null }, { license: '' }]) {
    assert.deepEqual(availablePhotos({ ...rock, photos: [{ ...photo, ...invalid }] }), [])
  }
})

test('Nikdy nenahrává cizí URL ani obrázek se skrytým SVG', () => {
  const sources = ['https://example.invalid/x.png', 'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/png;base64,PHN2Zy8+', 'data:image/jpeg;base64,', photo.src + '?>']
  assert.deepEqual(availablePhotos({ ...rock, photos: sources.map(src => ({ ...photo, src })) }), [])
})

test('Zákres vyžaduje jednoznačnou vazbu na povolenou cestu téže skály', () => {
  const linked = (...routes) => verifiedLines(photo, rock, routes, true)
  assert.equal(linked(route)[0].route.name, 'Test A')
  assert.deepEqual(linked(route)[0].points, points)
  assert.deepEqual(linked(route, { ...route, name: 'Jiná' }), [])
  assert.deepEqual(linked({ ...route, parentId: 'jiná' }), [])
  assert.deepEqual(linked({ ...route, rights: { online: true } }), [])
  assert.deepEqual(linked({ ...route, kind: 'rock' }), [])
})

test('Neověřená, nepovolená ani vadná linie se nekreslí ani zčásti', () => {
  const lines = [null, { ...line, verified: 'true' }, { ...line, rights: { offline: false } },
    ...[[], [[0, 1]], [[0, 1], [0, 1]], [[0, 1], [0, 2]], [[0, 0], [1, NaN]], [[0, 0], null, [1, 1]]]
      .map(points => ({ ...line, points }))]
  assert.deepEqual(verifiedLines({ ...photo, lines }, rock, [route], true), [])
})

test('Výřez nelze odtáhnout mimo obrázek a návrat na celek vynuluje posun', () => {
  assert.deepEqual(viewport(2, 500, -500, 300, 180), { zoom: 2, x: 150, y: -90 })
  assert.deepEqual(viewport(0.5, 65, 87, 300, 180), { zoom: 1, x: 0, y: 0 })
})

// Volitelné ověření skutečného dialogu s lokální instalací Playwright a Chrome.
test('Topo pro telefon – výběr, posun, vrstvy, výměna snímku a zavření', {
  skip: !process.env.RF_PLAYWRIGHT
}, async t => {
  const { chromium } = createRequire(import.meta.url)(resolve(process.env.RF_PLAYWRIGHT))
  const browser = await chromium.launch({ executablePath: process.env.RF_CHROME, headless: true })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.setDefaultTimeout(3000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  await page.setContent('<button id="open">Topo</button>')
  await page.addStyleTag({ path: fileURLToPath(new URL('../mobile/topo.css', import.meta.url)) })
  const code = await readFile(new URL('../mobile/topo.mjs', import.meta.url), 'base64')
  await page.evaluate(async ({ rock, route, code }) => {
    const { openTopo } = await import('data:text/javascript;base64,' + code)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 380
    rock.photos[0].src = canvas.toDataURL()
    rock.photos[0].rights = { online: true, offline: false }
    rock.photos[0].lines.push({ ...rock.photos[0].lines[0], points: [[0.8, 0.9], [0.8, 0.2]], routeId: 'mrak' })
    rock.photos.push({ ...rock.photos[0], id: 'other', lines: [], alt: 'Bez zákresu' })
    document.querySelector('#open').onclick = () => openTopo({
      rock, routes: [route, { ...route, id: 'mrak', name: 'Test B' }],
      routeId: route.id, onSelect: id => { window.selection = id }
    })
  }, { rock, route, code })
  const button = name => page.getByRole('button', { name })
  await button('Topo').click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await page.locator('svg [data-route="mrak"]').first().click()
  assert.equal(await button(/Test B/).getAttribute('aria-pressed'), 'true')
  await button(/Test A/).click()
  assert.equal(await button(/Test B/).getAttribute('aria-pressed'), 'false')
  await button(/Test B/).click()
  await page.getByText('Původ snímku').click()
  const source = await dialog.locator('details').innerText()
  assert.match(source, /ROCKFIELD/)
  assert.match(source, /CC BY 4.0/)
  assert.doesNotMatch(source, /\\n/)
  await button('Přiblížit').click()
  const zoom = page.getByRole('slider', { name: 'Zvětšení' })
  assert.ok(+await zoom.inputValue() > 1)
  const image = page.getByRole('img', { name: 'Ilustrační pohled' })
  const before = await image.boundingBox()
  await button('Posunout výřez vpravo').click()
  assert.ok((await image.boundingBox()).x < before.x)
  await button('Zamknout').click()
  assert.equal(await zoom.isDisabled(), true)
  const locked = await image.boundingBox()
  const drag = async () => {
    await page.mouse.move(160, 200)
    await page.mouse.down()
    await page.mouse.move(211, 210, { steps: 4 })
    await page.mouse.up()
  }
  await drag()
  assert.deepEqual(await image.boundingBox(), locked)
  await button('Odemknout').click()
  await drag()
  assert.ok((await image.boundingBox()).x > locked.x)
  await button('Celek').click()
  assert.equal(await zoom.inputValue(), '1')
  await page.getByRole('checkbox', { name: 'Linie' }).uncheck()
  assert.equal(await page.locator('svg [data-route="mrak"]').first().isVisible(), false)
  await button(/Bez zákresu/).click()
  assert.equal(await page.locator('svg [data-route]').count(), 0)
  await page.setViewportSize({ width: 320, height: 550 })
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth))
  await button('Zavřít').click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => window.selection), 'mrak')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'open')
  await button('Topo').click()
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.locator('dialog').waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
})
