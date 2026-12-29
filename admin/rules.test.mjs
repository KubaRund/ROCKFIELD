// Isolated synthetic fixtures for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readRule, ruleStatus, rulesSummary, duration, ruleContent, ruleText, setDuration } from './form.mjs'

const now = Date.parse('2026-03-15T12:00:00Z')
const rule = {
  text: 'Nástup · pěší přístup zakázán', source: 'DEMO 01',
  from: '2026-03-01T00:00:00Z', until: '2026-04-01T00:00:00Z',
  checkedAt: '2026-03-10T00:00:00Z', reviewAt: '2026-04-02T00:00:00Z',
  verified: true, conflict: false
}

test('Výslovná volba trvání zachová obsah, odstraní staré ověření a neodvodí trvalost z prázdného konce',()=>{
  const edited=structuredClone(rule)
  setDuration(edited,'permanent')
  assert.equal(duration(edited),'permanent')
  assert.equal(edited.verified,false)
  assert.equal(edited.until,null)
  assert.equal(ruleContent(edited),rule.text)
  assert.equal(ruleText(edited.text,'permanent'),edited.text)
  assert.equal(duration(JSON.parse(JSON.stringify(edited))),'permanent')
  setDuration(edited,'temporary')
  assert.equal(edited.text,rule.text)
  assert.equal(duration(edited),'temporary')
  assert.throws(()=>readRule(edited,duration(edited),now),/začátek i konec/)
  setDuration(edited,'unknown')
  assert.equal(duration(edited),'unknown')
  assert.equal(ruleStatus(edited,now),'Neověřeno')
})

test('Pravidlo zahrnuje začátek, nikoli koncovou hranici', () => {
  assert.equal(ruleStatus(rule, now), 'Platné omezení')
  const early = { ...rule, checkedAt: '2026-02-01T00:00:00Z' }
  assert.equal(ruleStatus(early, Date.parse(rule.from) - 1), 'Budoucí omezení')
  assert.equal(ruleStatus(early, Date.parse(rule.from)), 'Platné omezení')
  assert.equal(ruleStatus(rule, Date.parse(rule.until)), 'Neověřeno')
})

test('Nejistota a chybějící údaje nemají výklad otevřeno', () => {
  for (const patch of [
    { verified: false }, { conflict: true }, { conflict: undefined },
    { from: null }, { from: '2026-02-30T00:00:00Z' }, { until: null },
    { until: '2026-03-14T00:00:00Z' }, { reviewAt: null },
    { reviewAt: '2026-03-15T12:00:00Z' }, { checkedAt: null },
    { checkedAt: '2026-03-16T00:00:00Z' }, { text: '' }, { source: ' ' }
  ]) assert.equal(ruleStatus({ ...rule, ...patch }, now), 'Neověřeno', JSON.stringify(patch))
  assert.equal(ruleStatus(rule, now, false), 'Neověřeno')
  assert.equal(ruleStatus(rule, NaN), 'Neověřeno')
  assert.equal(rulesSummary([], now).status, 'Neověřeno')
})

test('Rozpor v konci téhož omezení zachová oba zdroje, souběh jiných omezení je možný', () => {
  const other = { ...rule, source: 'DEMO 02', until: '2026-04-05T00:00:00Z' }
  const both = rulesSummary([rule, other], now)
  assert.equal(both.status, 'Neověřeno')
  assert.equal(both.conflict, true)
  assert.deepEqual(both.entries.map(entry => entry.rule), [rule, other])
  assert.ok(both.entries.every(entry => entry.status === 'Neověřeno'))
  assert.equal(rulesSummary([rule, { ...other, text: 'Jiné omezení' }], now).status, 'Platné omezení')
  assert.equal(rulesSummary([rule, { ...other, verified: false }], now).status, 'Neověřeno')
  assert.equal(rulesSummary([rule], now, false).entries[0].rule.text, rule.text)
})

test('Trvalé pravidlo je výslovně označeno a má další kontrolu', () => {
  const permanent = readRule({ ...rule, until: null }, 'permanent', now)
  assert.match(permanent.text, /Trvalé/)
  assert.equal(permanent.until, null)
  assert.equal(ruleStatus(permanent, now), 'Platné omezení')
  assert.equal(ruleStatus(permanent, Date.parse(rule.reviewAt)), 'Neověřeno')
  assert.throws(() => readRule({ ...rule, reviewAt: null }, 'permanent', now), /kontrol/)
  assert.throws(() => readRule({ ...rule, until: null }, 'unknown', now), /ověř/)
})

test('Editor odmítne neúplné a časově obrácené intervaly i nedoložené ověření', () => {
  for (const patch of [
    { until: null }, { from: null }, { until: rule.from },
    { checkedAt: rule.until }, { checkedAt: null }, { reviewAt: rule.checkedAt },
    { from: '2026-02-30T12:00:00Z' }, { text: ' ' }, { source: ' ' }, { conflict: true }
  ]) assert.throws(() => readRule({ ...rule, ...patch }, 'temporary', now), Error)
  const draft = readRule({ ...rule, conflict: true, verified: false, extra: 1 }, 'temporary', now)
  assert.deepEqual(Object.keys(draft).sort(), Object.keys(rule).sort())
  assert.equal(draft.conflict, true)
  assert.equal(draft.verified, false)
  assert.equal(draft.until, '2026-04-01T00:00:00.000Z')
})
