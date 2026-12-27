import test from 'node:test'
import assert from 'node:assert/strict'
import * as viewport from '../mobile/viewport.mjs'

const center = { x: 0, y: 0, zoom: 1 }

test('zoom around a finger keeps the same point under the finger', () => {
  const next = viewport.zoomAt(center, 2, .75, .25)
  assert.deepEqual(next, { x: -.25, y: .25, zoom: 2 })
  assert.deepEqual(viewport.zoomAt(next, 1, .75, .25), center)
})

test('drag is bounded, ignores invalid deltas and leaves the confirmed view alone', () => {
  const start = {...center}
  const moved = viewport.panBy(start, .2, -.3)
  assert.deepEqual(moved, { x: .2, y: -.3, zoom: 1 })
  assert.deepEqual(start, center)
  assert.deepEqual(viewport.panBy(moved, NaN, 0), moved)
  assert.ok(viewport.panBy(center, 400, 0).x < 1)
})

test('pin labels colliding at narrow widths collapse to a single actionable group', () => {
  const groups = [{u:.1, v:.1, ids:['a']}, {u:.51,v:.1,ids:['b','c']}, {u:.85,v:.9,ids:['d']}]
  const labels = viewport.layoutPins(groups, 260, 210, 124, 52)
  assert.deepEqual(labels.map(g=>g.ids), [['a','b','c'],['d']])
  for (const label of labels) {
    assert.ok(label.x >= 62 && label.x <= 198)
    assert.ok(label.y >= 26 && label.y <= 184)
  }
  assert.deepEqual(groups[0].ids,['a'])
  assert.equal(viewport.layoutPins(groups, 500, 300, 124, 52).length, 3)
})
