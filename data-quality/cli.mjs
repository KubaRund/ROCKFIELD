import { createReadStream } from 'node:fs'
import { checkCatalog, checkRelease, requireValid, shape } from './catalog.mjs'
import { assessRestrictions, instant } from './time.mjs'
import { applyPackage, buildPackage } from './sync.mjs'

async function readJson(stream) {
  let total = 0
  const chunks = []
  for await (const chunk of stream) {
    total += chunk.length
    requireValid(total <= 8 * 1024 * 1024, 'input limit')
    chunks.push(chunk)
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  return JSON.parse(raw)
}

async function main([command, at, registryFile, use, ...extra]) {
  instant(at)
  if (command === 'seed') {
    const seed = await readJson(process.stdin)
    requireValid(Array.isArray(seed) && seed.length === 0, 'distribution must start empty')
    return { count: 0 }
  }
  if (command === 'inspect') {
    const rows = checkCatalog(await readJson(process.stdin), at)
    const unresolved = [...rows.values()].filter(r =>
      assessRestrictions(r.restrictions, at).state === 'unverified')
    return { count: rows.size, unverified: unresolved.length }
  }
  requireValid(['check', 'build', 'apply'].includes(command) && registryFile && use && !extra.length, 'arguments')
  const approvals = await readJson(createReadStream(registryFile))
  const input = await readJson(process.stdin)
  if (command === 'check') return checkRelease(input, approvals, { at, use })
  if (command === 'build') {
    shape(input, ['base', 'target'])
    return buildPackage(input.base, input.target, approvals, { at, use })
  }
  shape(input, ['base', 'pkg'])
  return applyPackage(input.base, input.pkg, approvals, { at, use })
}

try {
  const output = await main(process.argv.slice(2))
  process.stdout.write(JSON.stringify(output) + '\n')
} catch {
  // Parser and filesystem errors can contain private values or paths.
  console.error('Validation failed. Check input, timestamps, evidence and output permissions.')
  process.exitCode = 1
}
