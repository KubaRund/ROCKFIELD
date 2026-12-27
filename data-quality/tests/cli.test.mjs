import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { items, grant, at } from './fixtures/synthetic.mjs'
import { digest } from '../catalog.mjs'

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
const run = (command, input, ...args) => spawnSync(process.execPath, [cli, command, at, ...args],
  { input: JSON.stringify(input), encoding: 'utf8' })

test('inspect from stdin returns counts only and rejects unexpected columns without echo', () => {
  const ok = run('inspect', items)
  assert.equal(ok.status, 0, ok.stderr)
  assert.deepEqual(JSON.parse(ok.stdout), { count: 4, unverified: 3 })
  for (const bad of [[{ ...items[0], private: 'do-not-echo' }], 'do-not-echo']) {
    const failed = run('inspect', bad)
    assert.notEqual(failed.status, 0)
    assert.equal(failed.stdout, '')
    assert.doesNotMatch(failed.stderr, /do-not-echo/)
  }
})

test('real CLI builds and applies using a separate reviewed registry', async t => {
  const fs = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const path = await fs.mkdtemp(join(tmpdir(), 'rockfield-test-'))
  t.after(() => fs.rm(path, { recursive: true }))
  const file = join(path, 'registry.json')
  const registry = items.map(i => ({ ...grant, id: i.id, sha256: digest(i) }))
  await fs.writeFile(file, JSON.stringify(registry))
  const checked = run('check', items, file, 'offline')
  assert.equal(checked.status, 0)
  assert.deepEqual(JSON.parse(checked.stdout), { count: 4, unverified: ['a','s','r'], reviewAt: '2026-04-01T00:00:00Z' })
  assert.notEqual(run('check', items, file, 'share').status, 0)
  const base = { version: 0, items: [] }
  const target = { version: 1, items }
  const released = run('build', { base, target }, file, 'offline')
  assert.equal(released.status, 0, released.stderr)
  const pkg = JSON.parse(released.stdout)
  const applied = run('apply', { base, pkg }, file, 'offline')
  assert.equal(applied.status, 0, applied.stderr)
  assert.deepEqual(JSON.parse(applied.stdout), target)
  assert.notEqual(run('build', { base, target, registry }).status, 0)
  assert.notEqual(run('apply', { base, pkg }, file, 'share').status, 0)
})

test('distribution starts empty even when a test record claims to be verified', () => {
  const clean = run('seed', [])
  assert.equal(clean.status, 0)
  assert.deepEqual(JSON.parse(clean.stdout), { count: 0 })
  for (const sample of [items, [{ ...items[0], demo: true }], {}, null])
    assert.notEqual(run('seed', sample).status, 0)
})
