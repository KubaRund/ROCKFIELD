import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPackage, applyPackage } from '../sync.mjs'
import { digest } from '../catalog.mjs'
import { items, grant, at } from './fixtures/synthetic.mjs'

const options = { at, use: 'offline' }
const old = { version: 1, items }
const renamed = { ...items[2], name: 'T-02', revision: 2 }
const next = { version: 2, items: [items[0], items[1], renamed] }
const approve = rows => rows.map(item => ({ ...grant, id: item.id, sha256: digest(item) }))
const policy = approve(next.items)

test('full sync starts at zero and delta is compatible with v1', () => {
  const zero = { version: 0, items: [] }
  const full = buildPackage(zero, old, approve(items), options)
  assert.deepEqual(full.sync, { version: 1, items, deleted: [] })
  assert.deepEqual(applyPackage(zero, full, approve(items), options), old)
  const pkg = buildPackage(old, next, policy, options)
  assert.deepEqual(pkg.sync, { version: 2, items: [renamed], deleted: ['c'] })
  assert.equal(pkg.manifest.baseVersion, 1)
  assert.equal(pkg.manifest.reviewAt, '2026-05-01T00:00:00Z')
  assert.deepEqual(applyPackage(old, pkg, policy, options), next)
  assert.equal(JSON.stringify(pkg).includes(grant.evidence), false)
})

test('apply rechecks approvals, actual base and payload without modifying the prior copy', () => {
  const original = structuredClone(old)
  const pkg = buildPackage(old, next, policy, options)
  for (const edit of [
    p => p.sync.deleted.push('s'), p => p.sync.items[0].name = 'different',
    p => p.sync.version++, p => p.manifest.baseVersion--, p => p.manifest.targetHash = 'bad'
  ]) {
    const bad = structuredClone(pkg)
    edit(bad)
    assert.throws(() => applyPackage(old, bad, policy, options))
    assert.deepEqual(old, original)
  }
  assert.throws(() => applyPackage(next, pkg, policy, options))
  assert.throws(() => applyPackage({ ...old, items: items.slice(0, 3) }, pkg, policy, options))
  assert.throws(() => applyPackage(old, pkg, policy.slice(1), options))
  assert.throws(() => applyPackage(old, pkg, policy, { ...options, at: '2026-05-01T00:00:00Z' }))
  assert.throws(() => applyPackage(old, pkg, policy, { ...options, use: 'online' }))
  assert.deepEqual(old, original)
})

test('reject revision rollback, same-revision changes, lost parents and obsolete versions', () => {
  for (const target of [
    { ...next, version: 1 }, { ...next, version: -1 },
    { ...next, items: [items[0], items[1], { ...renamed, revision: 1 }] },
    { ...next, items: [items[0], renamed] }
  ]) assert.throws(() => buildPackage(old, target, approve(target.items), options))
  assert.throws(() => buildPackage(next, { ...old, version: 3 }, approve(items), options))
})

test('withdrawal can discard an expired base without distributing it', () => {
  const later = { ...options, at: '2026-09-01T00:00:00Z' }
  const empty = { version: 3, items: [] }
  const pkg = buildPackage(old, empty, [], later)
  assert.deepEqual(pkg.sync.items, [])
  assert.deepEqual(applyPackage(old, pkg, [], later), empty)
})

test('a recomputed checksum cannot justify an inconsistent or unapproved delta', () => {
  for (const edit of [
    p => p.sync.deleted.push('s'),
    p => p.sync.items.push(renamed),
    p => p.sync.items[0].revision = 1,
    p => p.sync.items[0].name = 'T-03',
    p => p.sync.items[0].proof = 'T-04'
  ]) {
    const pkg = buildPackage(old, next, policy, options)
    edit(pkg)
    pkg.manifest.syncHash = digest(pkg.sync)
    pkg.manifest.targetHash = digest({version: 2, items: [items[0], pkg.sync.items[0], items[1]]})
    assert.throws(() => applyPackage(old, pkg, policy, options))
  }
})
