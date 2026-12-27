import { checkCatalog, checkRelease, digest, requireValid, shape } from './catalog.mjs'
import { instant } from './time.mjs'

function checkVersion(snapshot) {
  shape(snapshot, ['version', 'items'])
  requireValid(Number.isSafeInteger(snapshot.version) && snapshot.version >= 0 &&
    (snapshot.version > 0 || snapshot.items.length === 0), 'invalid version')
}

function snapshotHash({ version, items }) {
  // A sync response describes a set, not a display order.
  const sorted = items.toSorted((a, b) => a.id === b.id ? 0 : a.id < b.id ? -1 : 1)
  return digest({ version, items: sorted })
}

// Both inputs are complete snapshots. Never use a partial import as the target.
export function buildPackage(base, target, approvals, options) {
  checkVersion(base)
  checkVersion(target)
  requireValid(target.version > base.version, 'version rollback')
  const before = checkCatalog(base.items, options.at)
  const { reviewAt } = checkRelease(target.items, approvals, options)
  const items = []
  for (const row of target.items) {
    const prior = before.get(row.id)
    before.delete(row.id)
    if (prior && digest(prior) === digest(row)) continue
    requireValid(!prior || (row.kind === prior.kind && row.revision > prior.revision), 'revision conflict')
    items.push(row)
  }
  const sync = { version: target.version, items, deleted: [...before.keys()] }
  const manifest = {
    schema: 1, use: options.use, generatedAt: options.at, reviewAt,
    baseVersion: base.version, baseHash: snapshotHash(base),
    targetHash: snapshotHash(target), syncHash: digest(sync)
  }
  return structuredClone({ manifest, sync })
}

// Return a candidate only after all checks. Caller swaps the stored snapshot atomically.
export function applyPackage(base, pkg, approvals, options) {
  shape(pkg, ['manifest', 'sync'])
  const { manifest: m, sync } = pkg
  shape(m, ['schema', 'use', 'generatedAt', 'reviewAt', 'baseVersion', 'baseHash', 'targetHash', 'syncHash'])
  shape(sync, ['version', 'items', 'deleted'])
  checkVersion(base)
  const rows = checkCatalog(base.items, options.at)
  requireValid(m.schema === 1 && m.use === options.use &&
    m.baseVersion === base.version && m.baseHash === snapshotHash(base), 'wrong base or output')
  requireValid(Number.isSafeInteger(sync.version) && sync.version > base.version &&
    Array.isArray(sync.items) && Array.isArray(sync.deleted) && m.syncHash === digest(sync), 'invalid sync')
  requireValid(instant(m.generatedAt) <= instant(options.at), 'future package')
  const seen = new Set()
  for (const id of sync.deleted) {
    requireValid(rows.delete(id), 'unknown deletion')
    seen.add(id)
  }
  for (const item of sync.items) {
    const prior = rows.get(item.id)
    requireValid(!seen.has(item.id) && (!prior || (item.kind === prior.kind &&
      item.revision > prior.revision)), 'duplicate or obsolete revision')
    seen.add(item.id)
    rows.set(item.id, item)
  }
  const result = { version: sync.version, items: [...rows.values()] }
  requireValid(snapshotHash(result) === m.targetHash, 'target mismatch')
  const issued = checkRelease(result.items, approvals, { ...options, at: m.generatedAt })
  requireValid(m.reviewAt === issued.reviewAt, 'review mismatch')
  checkRelease(result.items, approvals, options)
  return structuredClone(result)
}
