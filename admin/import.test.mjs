// Isolated synthetic fixtures for automated tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCSV, readCSV, mapHeaders, reviewRows, selectedItems, selectionId } from './api.mjs'

const rights = { online: true, offline: false, print: false, share: false }
const verified = { demo: false, verified: true, checkedAt: '2021-08-03T05:30:00.000Z', proof: 'Záznam ze zkoušky' }
const options = { ...verified, source: 'Archiv měření', rights, decimal: ',', units: 'm' }
const common = { ...verified, rights, source: options.source, revision: 1 }
const records = [
  { ...common, id: 'a', name: 'Sada DEMO', parentId: null, kind: 'area' },
  { ...common, id: 's', name: 'Sektor DEMO', parentId: 'a', kind: 'sector' },
  { ...common, id: 'r', name: 'Věž DEMO', parentId: 's', kind: 'rock' },
  { ...common, id: 'c', name: 'Mezi listy', parentId: 'r', kind: 'route',
    grade: '4+', scale: 'UIAA', protection: null, length: 10, revision: 3 }
]
const csv = 'id;typ;rodič;název;délka;stupeň;stupnice\n'
function preview(input, settings = {}) {
  const table = parseCSV(input, ';')
  return reviewRows(table, mapHeaders(table.headers), records, { ...options, ...settings })
}

test('CSV preserves signs, escaped quotes, CRLF and embedded separators', () => {
  const table = parseCSV('\ufeffid,description,grade\r\nx,"A, ""B""\r\nC",5-\r\n')
  assert.deepEqual(table.rows, [['x', 'A, "B"\nC', '5-']])
  assert.deepEqual(mapHeaders(['Název', 'délka', 'neznámý']), ['name', 'length', ''])
})

test('malformed, private, oversized and repeated headers are refused', () => {
  for (const bad of ['id,id\nx,y', 'Email,id\nx,y', 'a,b\n"bad', 'a,b\nx"y,z',
    'a,b\n"x"b,z', 'a,b\nx', 'a,b\nx,\0', 'a,b\nx,' + '1'.repeat(5000)]) {
    assert.throws(() => parseCSV(bad))
  }
})

test('manual column choices preserve order, ignore extras and cannot override provenance',()=>{
  const table=parseCSV('code\tzone\ttitle\textra\na1\toblast\tT-A\tunused','\t')
  const manual=keys=>mapHeaders(table.headers,undefined,keys)
  const mapping=manual(['id','kind','name',''])
  const rows=reviewRows(table,mapping,[],options)
  const [record]=selectedItems(rows,[{row:2}])
  assert.equal(record.id,'a1')
  assert.equal(record.kind,'area')
  assert.equal(record.name,'T-A')
  assert.equal(JSON.stringify(record).includes('unused'),false)
  for(const bad of [['id','name','name',''],['','kind','name',''],['id','kind','name','proof'],
    ['id','kind','name','rights'],['id','kind','name']])assert.throws(()=>manual(bad))
})

test('file is checked before decoding and must contain UTF-8 bytes', async () => {
  await assert.rejects(() => readCSV({ name: 'a.csv', size: 20e6 }), /MiB/)
  await assert.rejects(() => readCSV(new File([new Uint8Array([0xfe])], 'a.csv')), /UTF-8/)
  await assert.rejects(() => readCSV(new File(['id\nx'], 'a.htm')), /CSV/)
})

test('two explicitly selected drafts, deduplicated by row and safe on repeat', () => {
  const rows = preview(csv + 'c;route;r;;18,5;5;UIAA\nn;route;r;Jiná;16;3;UIAA')
  assert.deepEqual(rows.map(x => x.status), ['changed', 'new'])
  assert.deepEqual(selectedItems(rows, []), [])
  const choose = [{ row: 2, fields: ['length'] }, { row: 3 }, { row: 3 }]
  const selection = selectedItems(rows, choose)
  assert.equal(selection.length, 2)
  assert.deepEqual(selection[0], { ...records[3], length: 18.5 })
  assert.equal(selection[1].revision, 0)
  assert.equal(selection[1].grade, '3')
  assert.deepEqual(selectedItems(rows, choose), selection)
  assert.equal(records[3].length, 10)
})

test('no automatic overwrite, no accidental clears and no ambiguous identities', () => {
  const rows = preview(csv + [
    'c;route;r;;;;', 'd;route;r;MEZI LISTY;;;', 'x;route;r;Jiná;;;',
    'x;route;r;Jiná;;;', 'z;route;s;Nesprávný rodič;;;', 'm;route;r;=SUM(1);;;'
  ].join('\n'))
  assert.deepEqual(rows.map(x => x.status), ['same', 'duplicate', 'duplicate', 'duplicate', 'conflict', 'error'])
  assert.throws(() => selectedItems(rows, [{ row: 3 }]))
  assert.throws(() => selectedItems(rows, [{ row: 99 }]))
})

test('invalid length or coordinates are blocked, grade and scale travel together', () => {
  assert.equal(preview(csv + 'c;route;r;;-1;;')[0].status, 'error')
  assert.equal(preview('id;lat;lon\nr;91;0')[0].status, 'error')
  assert.equal(preview('id;lat;lon\nr;40;')[0].status, 'error')
  const rows = preview(csv + 'c;route;r;;;6a;FR')
  assert.throws(() => selectedItems(rows, [{ row: 2, fields: ['grade'] }]))
  assert.equal(selectedItems(rows, [{ row: 2 }])[0].scale, 'FR')
})

test('rights are explicit, not increased on update, and metadata stays out of payload', () => {
  const input = csv + 'c;route;r;;16;;'
  assert.throws(() => preview(input, { source: '' }))
  assert.throws(() => preview(input, { rights: {} }))
  assert.throws(() => preview(input, { verified: false }))
  assert.throws(() => preview(input, { checkedAt: '2200-01-01T00:00:00Z' }))
  assert.throws(() => preview(input, { proof: '' }))
  const rows = preview(input, { rights: { ...rights, print: true }, license: 'DEMO' })
  const [item] = selectedItems(rows, [{ row: 2 }])
  assert.deepEqual(item.rights, rights)
  assert.equal('license' in item, false)
  assert.equal(preview(csv + 'c;route;s;;14;;')[0].status, 'conflict')
})

test('proof, verification date and citation cannot be omitted from accepted changes', async () => {
  const values = { checkedAt: '2022-10-25T12:10:00.000Z', proof: 'L-7', source: 'Vlastní měření' }
  const rows = preview(csv + 'c;route;r;;21;;', values)
  const items = selectedItems(rows, [{ row: 2, fields: ['length'] }])
  assert.deepEqual(items[0], { ...records[3], ...values, length: 21 })
  assert.equal(await selectionId(items, 'oprava'), await selectionId(structuredClone(items), 'oprava'))
  assert.notEqual(await selectionId(items, 'oprava'), await selectionId([{...items[0], length: 22}], 'oprava'))
})

test('uncertified columns, sample rows and attempts to rename to a sibling are blocked', () => {
  for (const header of ['proof', 'verified', 'demo', 'credentials']) {
    assert.throws(() => parseCSV('id,' + header + '\nx,true'))
  }
  assert.equal(preview(csv + 'n;route;r;DEMO;;;')[0].status, 'error')
  const table = parseCSV('id;name\nn;Mezi listy', ';')
  const [row] = reviewRows(table, mapHeaders(table.headers),
    [...records, { ...records[3], id: 'n', name: 'Jiná' }], options)
  assert.equal(row.status, 'conflict')
})

test('archive, scope, unit conversion and explicit duplicate resolution', () => {
  const update = csv + 'c;route;r;;1850;;'
  const [row] = preview(update, { units: 'cm' })
  assert.equal(row.item.length, 18.5)
  assert.equal(preview(update, { areaId: 'another' })[0].status, 'conflict')
  const input = csv + 'm;route;r;Mezi listy;20;;'
  assert.equal(preview(input, { archived: [{ ...records[3], id: 'm' }] })[0].status, 'conflict')
  const chosen = preview(input, { resolutions: new Map([[2, { target: 'c' }]]) })
  assert.equal(selectedItems(chosen, [{ row: 2 }])[0].id, 'c')
  assert.equal(preview(input, { resolutions: new Map([[2, { separate: true }]]) })[0].status, 'new')
})

test('source changes cannot silently reuse the previous source date or expand rights', () => {
  const table = parseCSV('id;length\nc;21', ';')
  const changedAt = '2021-08-02T18:00:00Z'
  const [row] = reviewRows(table, mapHeaders(table.headers), [{...records[0]}, records[1], records[2],
    { ...records[3], changedAt }], { ...options, source: 'Jiný podklad' })
  assert.equal(row.status, 'conflict')
  const [restricted] = reviewRows(table, mapHeaders(table.headers), [records[0], records[1], records[2],
    { ...records[3], rights: { ...rights, print: true } }], options)
  assert.equal(restricted.status, 'conflict')
})
