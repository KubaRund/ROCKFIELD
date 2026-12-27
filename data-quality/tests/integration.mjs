import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { checkRelease, digest } from '../catalog.mjs'
import { buildPackage } from '../sync.mjs'
import { items, grant, at } from './fixtures/synthetic.mjs'
import assert from 'node:assert/strict'
// Run from the repository root, against trusted local source code only.
const [serverRoot = '.', mobileRoot = '.'] = process.argv.slice(2)
const { createServer } = await import(pathToFileURL(resolve(serverRoot, 'server/main.mjs')))
const { merge, loadGuide } = await import(pathToFileURL(resolve(mobileRoot, 'mobile/offline.mjs')))
const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
const server = createServer({dbPath:':memory:'})
server.listen(0,'127.0.0.1')
try {
  await once(server,'listening')
  const res = await fetch('http://127.0.0.1:'+server.address().port+'/api/v1/sync?since=0')
  assert.equal(res.status,200)
  const full = await res.json()
  assert.deepEqual(full.items,[])
  assert.deepEqual(full.deleted,[])
  const at = new Date().toISOString()
  const result=spawnSync(process.execPath,[cli,'seed',at],{input:JSON.stringify(full.items),encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(JSON.parse(result.stdout),{count:0})
  assert.equal(checkRelease(full.items,[],{at,use:'offline'}).count,0)
  assert.deepEqual(merge(loadGuide(),full).items,[])
  console.log('PASS empty /api/v1/sync -> seed -> offline release -> mobile')
} finally {server.close()}

// Synthetic test data below never reaches the running server or persistent storage.
const approved = v => v.items.map(i => ({ ...grant, id: i.id, sha256: digest(i) }))
const options = { at, use:'offline' }
const first = {version:1,items}
const second = {version:2,items:[...items.slice(0,2),{...items[2],revision:2,name:'T-02'}]}
const blank = loadGuide()
assert.deepEqual(blank.items,[])
const full = buildPackage({version:0,items:[]},first,approved(first),options)
const guide = merge(blank,full.sync)
const delta = buildPackage(first,second,approved(second),options)
const next = merge(guide,delta.sync)
assert.deepEqual(guide.items.map(i=>i.id),['a','s','r','c'])
assert.deepEqual(next.items.map(i=>i.id),['a','s','r'])
assert.equal(next.items[2].name,'T-02')
assert.equal(next.version,2)
assert.deepEqual(loadGuide().items,[])
console.log('PASS: mobile merge(full) and merge(delta), starting empty, no seed or storage writes')
