import test from 'node:test'
import assert from 'node:assert/strict'
import { instant, assessRestrictions } from '../time.mjs'

const now = '2026-03-01T10:00:00Z'
const notice = {
  text: 'DEMO access rule',
  verified: true, conflict: false, checkedAt: '2026-02-28T15:00:00Z',
  reviewAt: '2026-03-02T00:00:00Z',
  from: now, until: '2026-03-01T15:00:00Z',
  source: 'DEMO reference'
}

test('timestamps require explicit UTC and real calendar days', () => {
  for (const bad of [null, 0, '2026-02-29T00:00:00Z', '2026-03-01', '2026-03-01T24:00:00Z',
    '2026-03-01T10:00:00', '2026-03-01T10:00:00Z\n']) {
    assert.throws(() => instant(bad), /time/)
  }
  assert.equal(instant('2024-02-29T00:00:00.001Z'), 1709164800001)
})

test('retain simultaneous notices with different activities and time windows', () => {
  const future = { ...notice, text: 'DEMO climbing rule', from: '2026-03-01T12:00:00Z' }
  assert.deepEqual(assessRestrictions([notice, future], now), {
    state: 'documented',
    notices: [{ ...notice, phase: 'current' }, { ...future, phase: 'upcoming' }]
  })
})

test('absent, outdated or uncertain evidence never confirms access', () => {
  assert.deepEqual(assessRestrictions([], now), { state: 'unverified', notices: [] })
  for (const changes of [{ until: now }, { reviewAt: now }, { verified: false },
    { conflict: true }, { checkedAt: null },
    { checkedAt: '2026-03-01T10:00:01Z' }, { from: 'bad' }, { source: null }]) {
    const result = assessRestrictions([notice, { ...notice, text: 'old', ...changes }], now)
    assert.equal(result.state, 'unverified')
    assert.deepEqual(result.notices.map(n => n.text), ['DEMO access rule', 'old'])
  }
  assert.equal(assessRestrictions([notice], null).state, 'unverified')
})
