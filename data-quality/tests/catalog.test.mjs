import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkCatalog, checkRelease, digest } from '../catalog.mjs'
import { at, grant, items } from './fixtures/synthetic.mjs'

const approvals = items.map(item => ({ ...structuredClone(grant), id: item.id, sha256: digest(item) }))
const context = { at, use: 'offline' }

test('a reviewed release preserves unknowns, spelling and source times', () => {
  const copy = structuredClone(items)
  const result = checkRelease(copy, approvals, context)
  assert.deepEqual(copy, items)
  assert.equal(result.count, 4)
  assert.deepEqual(result.unverified, ['a', 's', 'r'])
  assert.equal(result.reviewAt, '2026-04-01T00:00:00Z')
  assert.equal(JSON.stringify(result).includes(grant.evidence), false)
})

for (const [label, change] of Object.entries({
  'demo content': r => r.demo = true,
  'personal fields': r => r.journal = [],
  'blank source': r => r.source = ' ',
  'unsafe revision': r => r.revision = 2 ** 54,
  'wrong hierarchy': r => r.parentId = 's',
  'missing parent': r => r.parentId = 'absent',
  'duplicate id': r => r.id = 'a',
  'negative length': r => r.length = -1,
  'empty grade': r => r.grade = '',
  'unattributed ordering': r => r.gradeOrder = ['5-'],
  'hidden coordinate': (_, rock) => Object.assign(rock, { lat: 1, lon: 1 }),
  'half coordinate': (_, rock) => Object.assign(rock, { lat: 0, visibility: 'exact' }),
  'out of range': (_, rock) => Object.assign(rock, { lat: 100, lon: 0, visibility: 'exact' }),
  'future verification': r => r.checkedAt = '2027-01-01T00:00:00Z',
  'change after verification': r => r.changedAt = '2026-03-01T11:00:00Z',
  'reversed interval': r => r.restrictions[0].until = '2025-01-01T00:00:00Z',
  'invalid channel': r => r.rights.share = 1,
  'unreviewed attachment': (_, rock) => rock.photos = [{src:'https://example.invalid'}],
  'nested private field': r => r.restrictions[0].note = 'test'
})) test('catalog rejects ' + label, () => {
  const copy = structuredClone(items)
  change(copy[3], copy[2])
  assert.throws(() => checkCatalog(copy, at))
})

for (const [label, change] of Object.entries({
  'absent approval': a => a.pop(),
  'two approvals': a => a.push(a[0]),
  'wrong area': a => a[0].scope = 'other',
  'unknown licence': a => a[0].license = 'unknown',
  'missing evidence': a => a[0].evidence = null,
  'unreviewed source': a => a[0].approved = false,
  'expiry at boundary': a => a[0].until = at,
  'forged licence': a => a[0].source = 'another',
  'overstated rights': a => a[0].rights.online = false,
  'offline revoked': a => a[0].rights.offline = false,
  'missing right': a => delete a[0].rights.print
})) test('release blocks ' + label, () => {
  const a = structuredClone(approvals)
  change(a)
  assert.throws(() => checkRelease(items, a, context))
})

test('links and stale approvals cannot authorise edited content or a different channel', () => {
  const copy = structuredClone(items)
  copy[2].name = 'T-03'
  assert.throws(() => checkRelease(copy, approvals, context), /digest/)
  for (const use of ['print', 'share', 'constructor', null])
    assert.throws(() => checkRelease(items, approvals, { at, use }))
  assert.throws(() => checkRelease(items, approvals, { at: '2026-05-01T00:00:00Z', use: 'offline' }))
})

test('empty seed accepted, explicit demo, synthetic citations and unverified media fail closed', () => {
  assert.equal(checkRelease([], [], context).count, 0)
  for (const patch of [
    { demo: true }, { demo: null }, { source: 'DEMO' }, { source: 'synthetic data' },
    { photos: [{ src: 'data:image/png;base64,AAAA' }] }, { topo: ['line'] },
    { safe: true }, { open: true }
  ]) {
    const row = { ...items[0], ...patch }
    assert.throws(() => checkRelease([row], [{ ...approvals[0], source: row.source, sha256: digest(row) }], context))
  }
})

test('no license, reviewer or self-reported authenticity can bypass registry checks', () => {
  for (const patch of [
    { authentic: false }, { authentic: null }, { reviewer: '' }, { locator: '' },
    { checkedAt: null }, { checkedAt: '2027-01-01T10:00:00Z' }, { sourceVersion: ' ' }
  ]) {
    assert.throws(() => checkRelease([items[0]], [{ ...approvals[0], ...patch }], context))
  }
})

test('preserve conflicts for inspection but never release them as verified restrictions', () => {
  const copy = structuredClone(items)
  copy[3].restrictions[0].conflict = true
  const registry = structuredClone(approvals)
  registry[3].sha256 = digest(copy[3])
  assert.equal(checkCatalog(copy, at).size, 4)
  assert.throws(() => checkRelease(copy, registry, context), /review/)
})

test('v1 requires public verification, time and a private proof kept outside sync', () => {
  for (const patch of [
    { verified: false }, { verified: null }, { checkedAt: null },
    { id: 'invalid id' }, { proof: 'private' }, { demo: true }, { rights: { ...items[0].rights, online: false } }
  ]) assert.throws(() => checkCatalog([{ ...items[0], ...patch }], at))
})

test('verified endpoint cannot silently treat an unreviewed newer warning as approved', () => {
  const changed = structuredClone(items)
  changed[3].restrictions[0].checkedAt = '2026-03-01T10:01:00Z'
  const registry = structuredClone(approvals)
  registry[3].sha256 = digest(changed[3])
  assert.throws(() => checkRelease(changed, registry, { ...context, at: '2026-03-01T10:02:00Z' }))
})

test('attribution requires creator, work, public URL, licence link and changes in the citation', () => {
  const grant = { ...approvals[0], license: 'CC-BY-4.0', creator: 'A-01', title: 'T-02',
    sourceUrl: 'https://example.invalid/ref', changes: 'T-03' }
  const parts = [grant.holder, grant.license, grant.creator, grant.title, grant.sourceUrl, grant.changes,
    'https://creativecommons.org/licenses/by/4.0/']
  function review(source) {
    const row = { ...items[0], source }
    return checkRelease([row], [{ ...grant, source, sha256: digest(row) }], context)
  }
  assert.equal(review(parts.join(' · ')).count, 1)
  for (const part of parts) assert.throws(() => review(parts.filter(t => t !== part).join(' · ')))
})

test('rights registry rejects unknown flags, including revoked entries', () => {
  for (const patch of [{ revoked: true }, { unexpected: true }]) {
    assert.throws(() => checkRelease([items[0]], [{ ...approvals[0], ...patch }], context))
  }
})

test('absence of a known source update cannot silently become the download time', () => {
  const snapshot = structuredClone(items)
  const result = checkRelease(snapshot, approvals, context)
  assert.equal(snapshot[3].changedAt, null)
  assert.equal(result.count, 4)
  assert.throws(() => checkRelease(items, approvals, { ...context, at: '2026-04-01T00:00:00Z' }))
})

test('a pending restriction schedules a fresh evaluation at its exact start', () => {
  const snapshot = structuredClone(items)
  const starts = '2026-03-01T10:01:00Z'
  snapshot[3].restrictions[0].from = starts
  const registry = structuredClone(approvals)
  registry[3].sha256 = digest(snapshot[3])
  assert.equal(checkRelease(snapshot, registry, context).reviewAt, starts)
})
