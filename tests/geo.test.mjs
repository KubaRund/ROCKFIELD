import test from 'node:test'
import assert from 'node:assert/strict'
import { projectPoint, fitBounds } from '../mobile/geo.mjs'

const bounds = { west: 10, east: 20, south: 40, north: 60 }
const rock = { lon: 14, lat: 50, visibility: 'exact' }

test('raster edges are inclusive with the origin at top left', () => {
  assert.deepEqual(projectPoint({ ...rock, lon: 10, lat: 60 }, bounds), { u: 0, v: 0 })
  assert.deepEqual(projectPoint({ ...rock, lon: 20, lat: 40 }, bounds), { u: 1, v: 1 })
})

test('Web Mercator projects latitude nonlinearly, even on a cropped raster', () => {
  const limit = 85.0511287798066
  const world = { west: -180, east: 180, north: limit, south: -limit }
  assert.deepEqual(projectPoint({ ...rock, lon: 0, lat: 0 }, world), { u: .5, v: .5 })
  // Latitude at the northern quarter of a standard slippy map.
  const point = { visibility: 'approximate', lon: -90, lat: 66.51326044311186 }
  const pos = projectPoint(point, world)
  assert.equal(pos.u, .25)
  assert.ok(Math.abs(pos.v - .25) < 1e-12)
  const crop = projectPoint(point, { ...world, south: 0, east: 0 })
  assert.equal(crop.u, .5)
  assert.ok(Math.abs(crop.v - .5) < 1e-12)
})

test('hidden and unknown visibility never produces a marker', () => {
  assert.equal(projectPoint(null, bounds), null)
  for (const visibility of ['hidden', undefined, null, '', 'public']) {
    assert.equal(projectPoint({ ...rock, visibility }, bounds), null)
  }
})

test('missing, out-of-bounds or malformed points are never clamped to the map', () => {
  for (const invalid of [
    { lon: null }, { lat: undefined }, { lon: NaN }, { lat: Infinity },
    { lon: '14' }, { lat: '50' }, { lat: 39 }, { lat: 60.001 },
    { lon: 9.99 }, { lon: 21 }, { lon: 374 }, { lat: 90 },
  ]) assert.equal(projectPoint({ ...rock, ...invalid }, bounds), null)
})

test('invalid, degenerate and non-Mercator bounds produce no marker', () => {
  assert.equal(projectPoint(rock, null), null)
  for (const invalid of [
    { north: undefined }, { west: null }, { east: NaN }, { north: '60' },
    { west: 20 }, { west: 30 }, { south: 60 }, { south: 70 },
    { north: 86 }, { south: -90 }, { west: -181 }, { east: 181 },
  ]) assert.equal(projectPoint(rock, { ...bounds, ...invalid }), null)
})

const hidden = { ...rock, lon: -28, visibility: 'hidden' }
const invalid = [{ ...rock, lat: 89 }, { ...rock, lon: NaN }, { ...rock, lon: -190 }, null, hidden]
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`)

test('fitting ignores unusable positions, including hidden outliers', () => {
  assert.equal(fitBounds([], 1), null)
  assert.equal(fitBounds(invalid, 1), null)
  assert.deepEqual(fitBounds([rock, ...invalid], 1), fitBounds([rock], 1))
})

test('a single location and coincident positions have a nonempty centred frame', () => {
  for (const aspect of [0, NaN, 1, .5, 2]) {
    const box = fitBounds([rock, rock], aspect)
    assert.ok(box.west < rock.lon && box.east > rock.lon)
    assert.ok(box.south < rock.lat && box.north > rock.lat)
    const point = projectPoint(rock, box)
    close(point.u, .5)
    close(point.v, .5)
  }
})

test('fitting preserves aspect in projected space and leaves 10% of the frame on each side', () => {
  const left = { ...rock, lat: 0, lon: -10 }
  const right = { ...left, lon: 10 }
  const above = { ...left, lat: 66.51326044311186, visibility: 'approximate' }
  const box = fitBounds([left, right], 2)
  close(projectPoint(left, box).u, .1)
  close(projectPoint(right, box).u, .9)
  const tall = fitBounds([left, above], .5)
  close(projectPoint(above, tall).v, .1)
  close(projectPoint(left, tall).v, .9)
  close(projectPoint(above, tall).u, .5)
  close(tall.east - tall.west, 90 / .8 * .5)
})

test('fitting near the edge moves the frame inwards and never excludes valid points', () => {
  const corners = [
    { ...rock, lat: 85.0511287798066, lon: 180 },
    { ...rock, lat: -85.0511287798066, lon: -180 },
  ]
  for (const group of [corners, [corners[0], rock], [corners[1]]]) {
    for (const aspect of [.25, 4]) {
      const box = fitBounds(group, aspect)
      for (const item of group) assert.ok(projectPoint(item, box))
    }
  }
})
