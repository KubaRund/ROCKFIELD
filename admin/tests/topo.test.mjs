// Isolated synthetic fixtures for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createTopo, validateTopo, previewLines, updatePoints, replaceImage,
  movePoint, pointOnImage, rasterType, stripJpegMetadata
} from '../form.mjs'

const routes = [{ id: 'r1', name: 'Smyšlená' }, { id: 'r2', name: 'Druhá' }]
const points = [[0.1, 1], [0.5, 0]]
function sample() {
  return createTopo({
    id: 'photo-1', verified:true, proof:'P-1', src: 'data:image/jpeg;base64,/9j/2Q==',
    author: 'DEMO', alt: 'Schéma', license: 'Vlastní DEMO', takenAt: '2026-07-26T00:00:00Z',
    rights: { online: true, offline: true },
    lines: [
      { routeId: 'r1', verified: true, points },
      { routeId: 'r2', verified: false, points }
    ]
  })
}
test('Public preview keeps only published lines with unchanged photo, route, geometry and rights', () => {
  const state = sample()
  const approved = sample()
  const visible = () => previewLines(state, routes, approved).map(l => l.routeId)
  assert.deepEqual(visible(), ['r1'])
  assert.deepEqual(previewLines(state, routes), [])
  assert.deepEqual(previewLines(state, routes.slice(1), approved), [])
  state.lines[1].verified = true
  assert.deepEqual(visible(), ['r1'])
  state.rights.online = false
  assert.deepEqual(visible(), [])
  state.rights.online = true
  state.lines[0].points.reverse()
  assert.deepEqual(visible(), [])
  state.lines[0].points.reverse()
  state.src = 'data:image/png;base64,iVBORw0KGgo='
  assert.deepEqual(visible(), [])
})
test('Editing removes verification, swapping photos clears geometry and uses a fresh ID', () => {
  const state = sample()
  updatePoints(state.lines[0], [[.7,.3], [.8,.4]])
  assert.equal(state.lines[0].verified, false)
  assert.deepEqual(state.lines[1].points, points)
  replaceImage(state, 'data:image/jpeg;base64,/9j/2Q==')
  assert.notEqual(state.id, 'photo-1')
  assert.deepEqual(state.lines, [])
  assert.equal(state.rights.online, false)
})
test('Deny rights and URLs by default and whitelist only the contract fields', () => {
  const draft = createTopo({ src: 'https://example.invalid/a.png', ignored: 'x', rights: { online: 'true' } })
  assert.equal(draft.src, '')
  assert.ok(!('ignored' in draft))
  assert.equal(draft.rights.online, false)
  assert.throws(() => validateTopo(draft, routes))
  const state = validateTopo(sample(), routes)
  assert.deepEqual(state.rights, {online:true,offline:true,print:false,share:false})
  assert.deepEqual(Object.keys(state).sort(), ['alt','author','id','license','lines','proof','rights','src','takenAt','verified'])
  assert.deepEqual(Object.keys(state.lines[0]).sort(), ['points','routeId','verified'])
})
test('Reject route changes outside rock, duplicate IDs, incomplete or malformed paths', () => {
  for (const change of [
    { routeId: 'moved' }, { routeId: 'r2' }, { points: [points[0]] }, { points: [points[1], points[1]] },
    { points: [points[0], [0, -1]] }, { points: [points[1], [NaN, 0]] }
  ]) {
    const s = sample()
    Object.assign(s.lines[0], change)
    assert.throws(() => validateTopo(s, routes))
    assert.deepEqual(previewLines(s, routes, sample()), [])
  }
  for (const change of [{ author: '' }, { proof: '' }, { verified: false }, { license: '' }, { alt: '  ' }, { takenAt: 'not a date' }]) {
    const s = sample()
    Object.assign(s, change)
    assert.throws(() => validateTopo(s, routes))
  }
})
test('No photo preview or draft without proof, verified origin and current rights', () => {
  for (const patch of [{verified:false},{proof:''},{rights:{online:false}},{license:' '},{author:''}]) {
    const s = { ...sample(), ...patch }
    assert.throws(() => validateTopo(s, routes))
    assert.deepEqual(previewLines(s, routes, sample()), [])
    assert.deepEqual(previewLines(sample(), routes, s), [])
  }
})
test('Normalized coordinates survive zoom and offsets, arrow moves clamp at edges', () => {
  assert.deepEqual(pointOnImage(110, 75, { left: 10, top: 50, width: 200, height: 100 }), [.5,.25])
  assert.deepEqual(pointOnImage(110, 75, { left: -90, top: 25, width: 400, height: 200 }), [.5,.25])
  assert.deepEqual(movePoint([.01, 1], -.02, .02), [0, 1])
})
test('Remove canvas ICC and comment headers, keep JPEG scan data', () => {
  const prefix = 'data:image/jpeg;base64,'
  const start = '\xff\xd8\xff\xe0\x00\x04OK'
  const extra = '\xff\xe2\x00\x05ICC\xff\xfe\x00\x03x'
  const end = '\xff\xda\x00\x04ok\xff\xd9'
  assert.equal(stripJpegMetadata(prefix + btoa(start + extra + end)), prefix + btoa(start + end))
  assert.throws(() => stripJpegMetadata(prefix + btoa(start + extra)))
})
test('Only JPEG or PNG magic numbers, reject SVG masquerading as raster', () => {
  assert.equal(rasterType(Uint8Array.from([255, 216, 255, 224])), 'image/jpeg')
  assert.equal(rasterType(Uint8Array.from([137,80,78,71,13,10,26,10])), 'image/png')
  assert.equal(rasterType(new TextEncoder().encode('<svg>')), null)
})
