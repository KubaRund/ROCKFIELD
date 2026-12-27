// SYNTHETIC TEST ONLY. Simulates reviewed records including the non-demo flag. No place, observation or external provider.
export const at = '2026-03-01T10:00:00Z'
export const citation = 'T-01 · CC0-1.0'
export const rights = { online: true, offline: true, share: false, print: false }
export const items = [
  { id: 'a', kind: 'area', parentId: null, name: 'T-A' },
  { id: 's', kind: 'sector', parentId: 'a', name: 'T-S' },
  { id: 'r', kind: 'rock', parentId: 's', name: 'T-R', visibility: 'hidden' },
  { id: 'c', kind: 'route', parentId: 'r', name: 'T-C', grade: '5-', scale: null, length: null,
    restrictions: [{ text: 'T-04', source: citation, from: '2026-02-01T00:00:00Z',
      until: '2026-06-01T00:00:00Z', checkedAt: at, reviewAt: '2026-04-01T00:00:00Z',
      verified: true, conflict: false }] }
].map(row => ({ ...row, demo: false, verified: true, source: citation, rights: { ...rights }, revision: 1,
  checkedAt: at, changedAt: null, expiresAt: '2026-05-01T00:00:00Z' }))

export const grant = {
  source: citation, sourceVersion: 'v1', holder: 'T-01',
  license: 'CC0-1.0', evidence: 'evidence-01', approved: true, scope: 'a',
  authentic: true, reviewer: 'reviewer-01', checkedAt: at, locator: 'ref-01',
  from: '2026-02-01T00:00:00Z', until: '2026-07-01T00:00:00Z',
  rights: { ...rights }
}
