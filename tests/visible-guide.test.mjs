// Internal fixtures only. Never ship this directory with the client.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as display from '../mobile/visibility.mjs'

const now = Date.parse('2026-02-01T10:00:00Z')
const chain = ['area', 'sector', 'rock', 'route'].map((kind, i) => ({
  kind, id: String(i), parentId: i ? String(i-1) : null,
  name: 'TEST ' + i, source: 'TEST ONLY', demo: false, verified: true,
  checkedAt: '2026-01-30T00:00:00Z', rights: { online: true, offline: true }
}))

test('unverified or demo parents hide descendants even if the leaf has rights', () => {
  for (const patch of [{verified:false}, {demo:true}, {demo:null}, {source:' '},
    {rights:{}}, {checkedAt:'invalid'}, {checkedAt:'2035-01-01'}]) {
    const items = structuredClone(chain)
    Object.assign(items[1],patch)
    const result = display.visibleGuide({items,online:true},now)
    assert.deepEqual(result.items.map(it=>it.kind),['area'])
  }
})

test('offline change removes online-only objects, preserves local records and version', () => {
  const items = structuredClone(chain).reverse()
  items[0].rights.offline = false
  const local = display.visibleGuide({version:2, items,online:false},now)
  assert.deepEqual(local.items.map(x=>x.id),['2','1','0'])
  assert.equal(local.version,2)
  assert.equal(display.visibleGuide({items,online:true},now).items.length,4)
})

test('expiration or conflict on a parent invalidates recency, retains the warning', () => {
  const items = structuredClone(chain)
  items[0].expiresAt = '2026-02-01T10:00:00Z'
  items[0].restrictions = [{text:'TEST', conflict:true}]
  assert.equal(display.isCurrent(items,true,now),false)
  assert.equal(display.isCurrent(chain,true,now),true)
  assert.equal(display.isCurrent(chain,false,now),false)
  assert.equal(display.visibleGuide({items,online:true},now).items[0].restrictions[0].text,'TEST')
})

test('no parent substitution, no inherited scale and no default position', () => {
  const items = structuredClone(chain)
  items[2].visibility = 'hidden'
  items[2].lat = 0
  items[2].lon = 0
  items[2].scale = 'TEST'
  const view = display.visibleGuide({items,online:true},now)
  assert.equal(view.items[2].lat,undefined)
  assert.equal(view.items[3].scale,undefined)
  items[3].parentId=items[0].id
  assert.equal(display.visibleGuide({items,online:true},now).items.length,3)
})
