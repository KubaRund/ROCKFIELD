export function actions(user,draft){
  const own=draft.author===user.username&&['owner','editor','reviewer'].includes(user.role)
  if(own&&draft.status==='draft')return ['submit','delete']
  if(own&&draft.status==='returned')return ['delete']
  if(draft.author!==user.username&&['owner','reviewer','publisher'].includes(user.role)&&draft.status==='submitted')return ['approve','return']
  if(['owner','publisher'].includes(user.role)&&draft.status==='approved')return ['publish']
  return []
}
export function client(token,host='',session){
  return async (path,body,method=body?'POST':'GET')=>{
    const headers={'Content-Type':'application/json'}
    if(token) headers.Authorization='Bearer '+token
    const response=await fetch(host+'/api/v1/admin'+path,{method,headers,body:JSON.stringify(body),
      cache:'no-store',redirect:'error',credentials:'omit',signal:session?AbortSignal.any([session,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)})
    const data=await response.json()
    if(!response.ok) throw Object.assign(Error(data.error||'Operace se nezdařila.'),{status:response.status})
    return data
  }
}
export function permits(state,role,action){
  if(role!=='owner'&&!(action==='media'&&['editor','reviewer'].includes(role)))return false
  if(state.capabilities)return state.capabilities[action]===true
  return state.restricted===false&&['media','import','export'].includes(action)
}
export function packageRequest(snapshot,action,reason){
  if(!Number.isSafeInteger(snapshot.version)||typeof snapshot.paused!=='boolean'||
    !['verify',snapshot.paused?'resume':'pause'].includes(action))throw Error('Obnovte stav distribuce.')
  if(!reason?.trim())throw Error('Uveďte důvod změny distribuce.')
  return {version:snapshot.version,action,reason:reason.trim()}
}
export function reportChange(report,status,comment){
  if(!comment?.trim())throw Error('Popište rozhodnutí.')
  return {revision:report.revision??0,status,comment:comment.trim()}
}
export function roleChange(data){
  const local=!['owner','disabled'].includes(data.role)
  if(local&&!data.areaId)throw Error('Vyberte oblast pro tuto roli.')
  if(!local&&(data.areaId||data.expiresAt))throw Error('Pro tuto roli nevyplňujte oblast ani konec pověření.')
  const end=data.expiresAt?Date.parse(data.expiresAt+'Z'):null
  if(end!==null&&!(end>Date.now()))throw Error('Platnost role musí končit v budoucnosti.')
  return {...data,areaId:local?data.areaId:null,expiresAt:end===null?null:new Date(end).toISOString()}
}

// Isolate the CSV vocabulary from the catalogue schema.
export const { readCSV, parseCSV, mapHeaders, reviewRows, selectedItems, selectionId, labels, states } = (() => {
  // CSV stays in memory. Only the explicitly selected complete Item versions leave this module.
  const labels = {
    id: 'ID', kind: 'Typ', parentId: 'Rodič', name: 'Název', description: 'Popis',
    access: 'Přístup', approach: 'Nástup', descent: 'Sestup', orientation: 'Orientace',
    material: 'Hornina', height: 'Výška', width: 'Šířka', length: 'Délka', terrain: 'Terén',
    inclination: 'Sklon', surface: 'Povrch', routeType: 'Typ lezení', protection: 'Jištění',
    grade: 'Stupeň', scale: 'Stupnice', lat: 'Zeměpisná šířka', lon: 'Zeměpisná délka',
    visibility: 'Viditelnost', order: 'Pořadí'
  }
  const kinds = { area: 'Oblast', sector: 'Sektor', rock: 'Skála', route: 'Cesta' }
  const parents = { sector: 'area', rock: 'sector', route: 'rock' }
  const permissions = { online: 'Online', offline: 'Offline', print: 'Tisk', share: 'Sdílení' }
  const states = {
    new: 'Nová', changed: 'Změna', same: 'Beze změny', error: 'Chyba',
    duplicate: 'Možná duplicita', conflict: 'Rozpor'
  }
  const fields = Object.keys(labels)
  const provenance = { source: 'Zdroj', proof: 'Interní doklad', checkedAt: 'Datum kontroly', expiresAt: 'Expirace' }
  const contentKey = key => !Object.hasOwn(provenance, key)
  const limit = 1024 * 1024
  const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
  const validate = (ok, message) => { if (!ok) throw new Error(message) }
  const sampleMarker = /\b(?:demo|syntetick\w*|fiktivni|dummy)\b/i
  const formula = /^[=+@]|^-(?!\d+(?:[.,]\d+)?$)/
  const editable = row => row.status === 'new' || row.status === 'changed'
  const pairs = [['lat', 'lon'], ['grade', 'scale']]

  async function readCSV(file) {
    validate(file?.size > 0 && file.size <= limit, 'Zvolte neprázdný soubor do 1 MiB.')
    validate(/\.csv$/i.test(file.name) && ['', 'text/plain', 'text/csv', 'application/csv',
      'application/vnd.ms-excel'].includes(file.type), 'Zvolte soubor CSV.')
    const bytes = await file.arrayBuffer()
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { throw new Error('Soubor musí používat UTF-8.') }
  }

  function parseCSV(text, delimiter = ',') {
    validate([',', ';', '\t'].includes(delimiter), 'Neplatný oddělovač.')
    validate(text.length <= limit && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text),
      'Nepovolená velikost nebo binární znaky v CSV.')
    const data = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n$/, '')
    const rows = []
    let row = [], cell = '', quoted = false, closed = false
    for (let i = 0; i <= data.length; i++) {
      const ch = data[i] ?? '\n'
      if (quoted) {
        if (ch !== '"') cell += ch
        else if (data[i + 1] === '"') { cell += '"'; i++ }
        else { quoted = false; closed = true }
      } else if (ch === delimiter || ch === '\n') {
        validate(row.length < 40 && cell.length <= 4096, 'Nejvýše 40 polí po 4 096 znacích.')
        row.push(cell.trim())
        closed = false
        cell = ''
        if (ch === '\n') {
          validate(rows.length <= 100, 'Do dávky vložte nejvýše 100 položek.')
          validate(!rows.length || row.length === rows[0].length,
            'Počet polí nesouhlasí se záhlavím. Řádek ' + (rows.length + 1) + '.')
          rows.push(row)
          row = []
        }
      } else {
        validate(!closed && !(ch === '"' && cell), 'Chyba uvozovek na řádku ' + (rows.length + 1) + '.')
        if (ch === '"') quoted = true
        else cell += ch
      }
    }
    validate(!quoted && rows.length > 1, 'Zkontrolujte uvozovky, záhlaví a řádky s daty.')
    const headers = rows.shift()
    const keys = headers.map(fold)
    validate(keys.every(Boolean) && new Set(keys).size === keys.length, 'Chybí název sloupce nebo se opakuje.')
    validate(!keys.some(k => /e.?mail|telefon|phone|denik|journal|heslo|password|token|osobni|soukrom|private|username|uzivatel/.test(k)),
      'Odstraňte soukromé sloupce. Do importu patří pouze ověřený katalog.')
    validate(!keys.some(k => /^(proof|verified|demo|credentials|doklad|hesla)$/.test(k)),
      'Ověření a oprávnění zadejte samostatně. Odstraňte odpovídající sloupce.')
    return { headers, rows }
  }

  function mapHeaders(headers, allowed = fields, choices) {
    if (choices !== undefined) {
      const selected = choices.filter(Boolean)
      validate(choices.length === headers.length && selected.includes('id') &&
        choices.every(key => key === '' || (fields.includes(key) && allowed.includes(key))) &&
        new Set(selected).size === selected.length,
        'Přiřaďte stabilní ID a každé pole nejvýše jednou.')
      return [...choices]
    }
    return headers.map(h => fields.find(k => allowed.includes(k) &&
      [fold(k), fold(labels[k])].includes(fold(h))) ?? '')
  }

  function convert(key, raw, settings) {
    validate(!formula.test(raw) && !/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(raw),
      labels[key] + ' obsahuje možný vzorec nebo osobní údaj.')
    if (key === 'kind') {
      const kind = Object.keys(kinds).find(k => [k, fold(kinds[k])].includes(fold(raw)))
      validate(kind, 'Typ musí být oblast, sektor, skála nebo cesta.')
      return kind
    }
    if (key === 'visibility') validate(['exact', 'approximate', 'hidden'].includes(raw),
      'Viditelnost musí být exact, approximate nebo hidden.')
    if (['order', 'lat', 'lon', 'height', 'length', 'width', 'inclination'].includes(key)) {
      const n = Number(raw.replace(',', '.'))
      validate(/^-?\d+(?:[.,]\d+)?$/.test(raw) && !raw.includes(settings.decimal === ',' ? '.' : ',') &&
        Number.isFinite(n), labels[key] + ' vyžaduje číslo se zvolenou desetinnou značkou.')
      if (key === 'inclination') return n
      if (key === 'lat' || key === 'lon') validate(Math.abs(n) <= (key === 'lat' ? 90 : 180),
        'Souřadnice mimo WGS 84.')
      else if (key === 'order') validate(Number.isSafeInteger(n) && n >= 0, 'Pořadí musí být celé nezáporné číslo.')
      else {
        validate(n > 0, labels[key] + ' musí být kladná.')
        return settings.units === 'cm' ? n / 100 : n
      }
      return n
    }
    return raw
  }

  function near(a, b) {
    return [a.lat, a.lon, b.lat, b.lon].every(Number.isFinite) &&
      Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) < .00015
  }

  function similar(a, b) {
    return a.kind === b.kind && (near(a, b) || (a.parentId === b.parentId &&
      [b.name, ...(b.aliases ?? [])].some(v => fold(a.name) === fold(v))))
  }

  function reviewRows(table, mapping, records, settings) {
    const { source, rights, proof, verified, checkedAt, expiresAt, archived = [], resolutions = new Map(), areaId } = settings
    validate(source?.trim() && !formula.test(source.trim()), 'Doplňte veřejný zdroj sady.')
    validate(proof?.trim() && verified === true && Date.parse(checkedAt) <= Date.now(),
      'Doplňte doklad, potvrďte ověření dat a zadejte skutečné datum kontroly.')
    validate(!sampleMarker.test(fold(source + ' ' + proof)),
      'Ukázkové údaje do katalogu nepatří.')
    validate(rights?.online && Object.keys(permissions).every(k => typeof rights[k] === 'boolean'),
      'Potvrďte oprávnění k použití dat v průvodci.')
    if (settings.strict) validate(Date.parse(expiresAt) > Date.now(), 'Uveďte budoucí expiraci.')
    mapHeaders(table.headers, fields, mapping)
    const catalog = new Map(records.map(item => [item.id, item]))
    const rows = table.rows.map((cells, index) => {
      const row = index + 2
      const plan = { row, id: cells[mapping.indexOf('id')], status: 'error' }
      try {
        const values = {}
        mapping.forEach((key, j) => {
          if (key && cells[j]) values[key] = convert(key, cells[j], settings)
        })
        validate(!cells.some(cell => sampleMarker.test(fold(cell))),
          'Ukázkové záznamy nelze importovat.')
        validate(/^[\w-]{1,80}$/.test(values.id ?? ''), 'Chybí platné ID (písmena ASCII, čísla, - nebo _).')
        const decision = resolutions.get(row)
        if (decision?.target) values.id = decision.target
        plan.id = values.id
        const old = catalog.get(values.id)
        const item = old ? { ...old, ...values } :
          { revision: 0, parentId: null, rights: { ...rights }, demo: false, verified: true, ...values }
        validate(item.kind && item.name && item.name.length <= 180, 'Položka vyžaduje typ a název do 180 znaků.')
        if (values.grade && !item.scale && settings.scale?.trim()) item.scale = settings.scale.trim()
        validate((values.lat == null) === (values.lon == null) && (values.lat == null || item.kind === 'rock'),
          'Uveďte obě souřadnice současně a pouze u skály.')
        validate(!values.grade || item.scale, 'Doplňte původní stupnici.')
        validate(!values.scale || values.grade, 'Změnu stupnice doplňte původním stupněm.')
        if (values.lat != null && !item.visibility) item.visibility = 'hidden'
        plan.status = 'conflict'
        validate(item.demo === false && item.verified === true, 'Import vyžaduje ověřený obsah.')
        validate(!old?.photos?.length, 'U položky s přílohou použijte ruční úpravu.')
        validate(!old?.rights?.export || rights.export, 'Ověřte oprávnění k exportu nebo upravte práva ručně.')
        validate(!old?.gradeOrder?.length || old.scale === item.scale,
          'Změnu stupnice u položky s řazením stupňů vyřešte ručně.')
        validate(!old || (item.kind === old.kind && item.parentId === old.parentId),
          'ID nesouhlasí s typem či rodičem. Přesun vyřešte ručně.')
        validate(!old || Object.keys(permissions).every(k => !old.rights[k] || rights[k]),
          'Oprávnění sady nepokrývají všechna současná použití.')
        validate(item.kind === 'area' ? !item.parentId : catalog.get(item.parentId)?.kind === parents[item.kind],
          'Ověřte typ a ID vydaného rodiče.')
        if (areaId) {
          let current = item
          for (let i = 0; current && current.kind !== 'area' && i < 3; i++) current = catalog.get(current.parentId)
          validate(current?.id === areaId, 'Položka leží mimo vybranou oblast.')
        }
        validate(!archived.some(v => v.id === item.id), 'ID je v archivu. Použijte obnovu.')
        validate(!old || values.lat == null || old.lat == null || near(old, item),
          'Poloha se výrazně liší od bodu v katalogu. Zkontrolujte ji ručně.')
        const keys = fields.filter(k => item[k] != null && item[k] !== old?.[k])
        if (old && keys.length) {
          validate(source === old.source || (!old.changedAt && !old.expiresAt),
            'Platnost a datum změny původního zdroje zkontrolujte ručně.')
          validate(Date.parse(checkedAt) >= Date.parse(old.checkedAt),
            'Kontrola sady předchází kontrole v katalogu.')
          validate(!old.expiresAt || Date.parse(old.expiresAt) > Date.now(),
            'Platnost záznamu vypršela. Použijte editor zdrojů.')
          if (['name', 'lat', 'lon'].some(k => keys.includes(k))) {
            validate(![...records, ...archived].some(v => v.id !== old.id && similar(item, v) && !similar(old, v)),
              'Nový název nebo bod odpovídá jiné položce. Zkontrolujte shodu samostatně.')
          }
        }
        if (keys.length) {
          Object.assign(item, { source, proof, checkedAt })
          if (expiresAt) item.expiresAt = expiresAt
          for (const key of Object.keys(provenance)) if (old?.[key] !== item[key]) keys.push(key)
        }
        Object.assign(plan, { item, old, keys, status: old ? keys.length ? 'changed' : 'same' : 'new' })
        if (!old) {
          const matches = [...records, ...archived].filter(b => similar(item, b))
          if (matches.length && !decision?.separate) Object.assign(plan, {
            status: 'duplicate', message: 'Podobná položka v katalogu nebo archivu.',
            candidates: matches.filter(b => catalog.has(b.id) && b.parentId === item.parentId)
          })
        }
      } catch (error) {
        plan.message = error.message
      }
      return plan
    })
    for (const a of rows) {
      if (!editable(a)) continue
      const sameId = rows.some(b => b !== a && a.id === b.id)
      const sameName = rows.some(b => b !== a && b.item && similar(a.item, b.item))
      if (sameId || sameName) {
        a.status = 'duplicate'
        a.message = sameId ? 'ID v dávce se opakuje.' : 'Podobné položky v téže dávce. Ověřte je jednotlivě.'
      }
    }
    return rows
  }

  function selectedItems(rows, choices) {
    const selected = new Map()
    for (const choice of choices) {
      const plan = rows.find(v => v.row === choice.row)
      validate(plan && editable(plan), 'Nelze zahrnout neověřený řádek.')
      const { old, item, keys } = plan
      const include = new Set(choice.fields ?? keys)
      validate([...include].some(contentKey) && [...include].every(k => keys.includes(k)),
        'Vyberte změněná pole.')
      for (const pair of pairs) {
        if (pair.every(k => keys.includes(k))) validate(pair.every(k => include.has(k)) ||
          pair.every(k => !include.has(k)), 'Související údaje musí být zahrnuty společně.')
      }
      const result = old ? { ...old } : { demo: false, verified: true, revision: 0, parentId: null, rights: item.rights }
      for (const key of include) result[key] = item[key]
      for (const k of Object.keys(provenance)) if (Object.hasOwn(item,k)) result[k] = item[k]
      validate(result.id && result.kind && result.name && (result.kind === 'area' || result.parentId),
        'Chybí základní údaje nové položky.')
      validate(result.lat == null || result.visibility, 'U bodu vyberte také viditelnost.')
      selected.set(result.id, result)
    }
    return [...selected.values()]
  }

  async function selectionId(items, reason) {
    const serialized = JSON.stringify([items, reason])
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))
    return 'csv-' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  }

  return { readCSV, parseCSV, mapHeaders, reviewRows, selectedItems, selectionId, labels, states }
})()
