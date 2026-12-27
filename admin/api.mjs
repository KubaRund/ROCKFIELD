export const roles = {
  owner:'Vlastník', editor:'Editor', reviewer:'Kontrolor', publisher:'Vydavatel',
  moderator:'Moderátor', disabled:'Pozastaveno'
}
const permissions = {
  owner:['read','edit','review','publish','moderate','roles','audit','import'],
  editor:['read','edit'], reviewer:['read','edit','review'], publisher:['read','review','publish'],
  moderator:['read','moderate']
}

export function allowed(role, ability) {
  return Object.hasOwn(permissions, role) && permissions[role].includes(ability)
}
export function actions(draft, user) {
  const author = draft.author === user.username
  if (author && allowed(user.role,'edit')) {
    if (draft.status === 'draft') return ['submit','delete']
    if (draft.status === 'returned') return ['delete']
  }
  if (!author && draft.status === 'submitted' && allowed(user.role,'review')) return ['approve','return']
  if (draft.status === 'approved' && allowed(user.role,'publish')) return ['publish']
  return []
}

export const kinds = {area:'Oblast',sector:'Sektor',rock:'Skála',route:'Cesta'}
export const parents = {area:null,sector:'area',rock:'sector',route:'rock'}
export const fields = {
  name:'Název',parentId:'Nadřazená položka',aliases:'Další názvy',order:'Pořadí',
  description:'Popis',access:'Přístup',approach:'Nástup',descent:'Sestup',orientation:'Orientace',
  material:'Hornina',height:'Výška (m)',width:'Šířka (m)',inclination:'Sklon',surface:'Povrch',terrain:'Terén',
  length:'Délka (m)',grade:'Původní stupeň',scale:'Stupnice',gradeOrder:'Řazení stupňů',
  protection:'Jištění',routeType:'Typ lezení',lat:'Šířka WGS 84',lon:'Délka WGS 84',visibility:'Přesnost polohy',
  proof:'Neveřejný doklad o původu a právech',source:'Veřejná citace zdroje',checkedAt:'Kontrola zdroje',changedAt:'Změna zdroje',expiresAt:'Konec platnosti',
  rights:'Oprávnění',restrictions:'Omezení',photos:'Fotografie a topo'
}
export function fold(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
}
export function findItems(items,q) {
  const needle=fold(q)
  return items.filter(v=>[v.id,v.name,v.source,v.grade,v.scale,...v.aliases||[]].some(s=>fold(s).includes(needle)))
}
export function tree(items, parent = null) {
  const children=new Map()
  for(const item of items) {
    const key=item.parentId ?? null
    if(!children.has(key)) children.set(key,[])
    children.get(key).push(item)
  }
  const seen=new Set([parent]), result=[]
  function visit(key) {
    const rows=children.get(key)||[]
    rows.sort((a,b)=>(a.order??Infinity)-(b.order??Infinity)||a.name.localeCompare(b.name,'cs'))
    for(const row of rows) {
      if(seen.has(row.id)) continue
      seen.add(row.id)
      result.push(row)
      visit(row.id)
    }
  }
  visit(parent)
  return result
}
export function descendants(items,id) { return tree(items,id) }
export function scope(items,area) {
  if(!area) return items
  const root=items.find(v=>v.id===area && v.kind==='area')
  return root ? [root,...descendants(items,area)] : []
}

function equal(a,b) {
  if(a===b || (a==null && b==null)) return true
  if(!a || !b || typeof a!=='object' || typeof b!=='object') return false
  return Array.isArray(a)===Array.isArray(b) && Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]))
}
const bundles=[['grade','scale','gradeOrder'],['lat','lon','visibility'],['source','proof','rights','checkedAt','changedAt','expiresAt']]
export function changes(before,after) {
  const groups=[]
  for(const key of Object.keys(fields)) {
    const keys=bundles.find(v=>v.includes(key))||[key]
    if(keys[0]!==key || keys.every(k=>equal(before?.[k],after[k]))) continue
    groups.push({keys,key,label:keys.length>1 ? keys.map(k=>fields[k]).join(' · ') : fields[key]})
  }
  return groups
}
export function compose(before,after,selection) {
  if(!before) return after
  const item=structuredClone(before)
  for(const {keys,key} of changes(before,after)) {
    if(!selection.includes(key)) continue
    for(const k of keys) {
      if(after[k]===undefined) delete item[k]
      else item[k]=after[k]
    }
  }
  return item
}
export function canRestore(item,items) {
  return item.kind==='area' ? item.parentId===null :
    items.some(p=>p.id===item.parentId && p.kind===parents[item.kind])
}
export function validate(item,items) {
  if(!/^[A-Za-z0-9_-]+$/.test(item.id)||!Object.hasOwn(kinds,item.kind)||item.demo!==false)
    throw Error('Použijte platné ID a pouze skutečné podklady.')
  if(item.verified!==true||!item.proof?.trim()||!(Date.parse(item.checkedAt)<=Date.now()))
    throw Error('Ověřte původ, vyplňte doklad a čas kontroly v minulosti.')
  if(item.expiresAt && !(Date.parse(item.expiresAt)>Date.now())) throw Error('Platnost zdroje vypršela.')
  if(/\b(?:demo|syntetick\w*|fiktivni|dummy)\b/i.test(fold([item.name,item.source,item.proof].join(' '))))
    throw Error('Ukázkové údaje do katalogu nepatří.')
  if(item.changedAt&&Date.parse(item.changedAt)>Date.parse(item.checkedAt))
    throw Error('Po změně zdroje proveďte novou kontrolu.')
  if(!item.name?.trim()||!item.source?.trim()||!item.rights?.online)
    throw Error('Vyplňte název, zdroj a doložte právo k zobrazení.')
  if(!canRestore(item,items)) throw Error('Zvolte vydaného rodiče správného typu.')
  if(!item.revision && items.some(p=>p.id===item.id)) throw Error('Toto ID se už používá.')
  for(const k of ['length','height','width','order']) {
    const val=item[k]
    if(val!=null && (!Number.isFinite(val)||val<0||(!val&&k!=='order'))) throw Error('Zkontrolujte údaj „'+fields[k]+'“.')
  }
  if(item.lat!=null||item.lon!=null) {
    if(item.kind!=='rock'||!Number.isFinite(item.lat)||!Number.isFinite(item.lon)||Math.abs(item.lat)>90||Math.abs(item.lon)>180)
      throw Error('Zadejte obě souřadnice skály v rozsahu ±90° a ±180°.')
    if(!['exact','approximate','hidden'].includes(item.visibility)) throw Error('Určete viditelnost polohy.')
  }
  if(item.gradeOrder?.length && (!item.scale || new Set(item.gradeOrder).size!==item.gradeOrder.length))
    throw Error('Řazení vyžaduje známou stupnici a jedinečné stupně.')
  return item
}

// The server accepts only changed keys. Provenance and new records are indivisible.
export function reviewGroups(draft) {
  const {before,item,approvedFields}=draft
  if(!before) return null
  const keys=[...new Set([...Object.keys(before),...Object.keys(item)])]
    .filter(k=>k!=='revision'&&!equal(before[k],item[k]))
  if(keys.some(k=>['source','proof','verified','rights','checkedAt','changedAt','expiresAt'].includes(k))) return null
  const remaining=new Set(keys.filter(k=>!approvedFields||approvedFields.includes(k)))
  const result=[]
  for(const set of [['grade','scale','gradeOrder'],['lat','lon','visibility'],['parentId','photos','restrictions']]) {
    const group=set.filter(k=>remaining.delete(k))
    if(group.length) result.push(group)
  }
  return [...result,...[...remaining].map(k=>[k])]
}

export function reviewable(item,now=Date.now()) {
  if(item.restrictions?.some(r=>!r.verified||r.conflict||!r.text?.trim()||!r.source?.trim()||
      !(Date.parse(r.checkedAt)<=now && now<Date.parse(r.reviewAt))||
      !Number.isFinite(Date.parse(r.from))||
      (r.until?!(Date.parse(r.from)<Date.parse(r.until)&&now<Date.parse(r.until)):!r.text.startsWith('Trvalé omezení · '))))
    throw Error('Omezení vyžaduje nové ověření, doložené trvání nebo vyřešení rozporu.')
  if(item.photos?.some(p=>!p.verified||!p.proof?.trim()||!p.author?.trim()||!p.license?.trim()||!p.rights?.online))
    throw Error('Chybí doklad o ověření fotografie a oprávnění k použití.')
}

export function importBody(items,{batchId,reason}) {
  if(!items.length||items.length>100||new Set(items.map(v=>v.id)).size!==items.length)
    throw Error('Vyberte 1 až 100 různých položek.')
  if(!batchId || !reason?.trim()) throw Error('Chybí označení dávky nebo důvod.')
  return {batchId,reason,confirmed:true,items}
}

export function createApi(send=fetch) {
  let token
  async function request(path,body,method=body===undefined?'GET':'POST') {
    const login=path==='/login'
    if(!/^\/[a-zA-Z0-9/_-]+$/.test(path) || path.includes('//')) throw Error('Neplatný požadavek.')
    if(!login&&!token) throw Error('Přihlaste se do správy.')
    const headers={'Content-Type':'application/json'}
    if(!login) headers.Authorization='Bearer '+token
    const response=await send('/api/v1/admin'+path,{
      method,headers,body:JSON.stringify(body),credentials:'omit',
      cache:'no-store',redirect:'error',mode:'same-origin',signal:AbortSignal.timeout(30000)
    })
    if(response.status===401) token=undefined
    const data=await response.json().catch(()=>null)
    if(!response.ok||!data) throw Object.assign(Error(data?.error||'Server nevrátil platnou odpověď.'),{status:response.status})
    return data
  }
  return {
    request,
    async login(body) {
      const session=await request('/login',body)
      if(!session.token||!allowed(session.role,'read')) throw Error('Účet nemá přístup ke správě.')
      token=session.token
      return {role:session.role,username:session.username,areaId:session.areaId??null}
    },
    logout() {
      const result=request('/logout',{})
      token=undefined
      return result
    }
  }
}

// Isolate the CSV vocabulary from the catalogue schema.
export const { readCSV, parseCSV, mapHeaders, reviewRows, selectedItems, selectionId, mountImport } = (() => {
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
  const provenance = { source: 'Zdroj', proof: 'Interní doklad', checkedAt: 'Datum kontroly' }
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
      'Odstraňte soukromé sloupce. Import smí obsahovat jen syntetický katalog.')
    validate(!keys.some(k => /^(proof|verified|demo|credentials|doklad|hesla)$/.test(k)),
      'Ověření a oprávnění zadejte samostatně. Odstraňte odpovídající sloupce.')
    return { headers, rows }
  }

  function mapHeaders(headers, allowed = fields) {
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
    const { source, rights, proof, verified, checkedAt, archived = [], resolutions = new Map(), areaId } = settings
    validate(source?.trim() && !formula.test(source.trim()), 'Doplňte veřejný zdroj sady.')
    validate(proof?.trim() && verified === true && Date.parse(checkedAt) <= Date.now(),
      'Doplňte doklad, potvrďte ověření dat a zadejte skutečné datum kontroly.')
    validate(!sampleMarker.test(fold(source + ' ' + proof)),
      'Ukázkové údaje do katalogu nepatří.')
    validate(rights?.online && Object.keys(permissions).every(k => typeof rights[k] === 'boolean'),
      'Potvrďte oprávnění k použití dat v průvodci.')
    const mapped = mapping.filter(Boolean)
    validate(mapping.length === table.headers.length && mapped.includes('id') &&
      mapped.every(k => fields.includes(k)) && new Set(mapped).size === mapped.length,
      'Přiřaďte stabilní ID a každé pole nejvýše jednou.')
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
      for (const k of Object.keys(provenance)) result[k] = item[k]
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

  // User-supplied values are always inserted as text nodes or control values.
  function el(tag, ...children) {
    const element = document.createElement(tag)
    element.append(...children)
    return element
  }
  function button(label, fn, primary = false) {
    const action = el('button', label)
    action.type = 'button'
    if (primary) action.className = 'batch-primary'
    action.addEventListener('click', fn)
    return action
  }
  function select(entries, value) {
    const control = el('select')
    for (const [k, label] of entries) control.add(new Option(label, k))
    if (value !== undefined) control.value = value
    return control
  }
  function input(type, placeholder = '') {
    const control = el('input')
    control.type = type
    control.placeholder = placeholder
    control.maxLength = 100
    return control
  }
  function grid(...children) {
    const group = el('div', ...children)
    group.className = 'batch-grid'
    return group
  }

  function mountImport(root, { records, archived = [], fields: allowed = fields, onSubmit }) {
    const ui = el('section')
    ui.className = 'batch'
    root.replaceChildren(ui)
    const proof = input('text', 'Číslo nebo název dokladu')
    const source = input('text', 'Označení zdroje a verze sady')
    const permission = input('checkbox')
    const checkedAt = input('datetime-local')
    const attachment = input('file')
    attachment.accept = '.csv'
    attachment.disabled = true
    const area = select([['', 'Celý povolený katalog'], ...records.filter(r => r.kind === 'area').map(r => [r.id, r.name])])
    const rights = Object.entries(permissions).map(([key, title]) => ({ key, title, box: input('checkbox') }))
    const separator = select([[';', 'Středník'], [',', 'Čárka'], ['\t', 'Tabulátor']])
    const decimal = select([[',', 'Čárka'], ['.', 'Tečka']])
    const units = select([['m', 'Metry'], ['cm', 'Centimetry']])
    const scale = input('text', 'Pouze při shodě celé sady')
    const reason = input('text', 'Důvod a případné odlišení podobných položek')
    reason.maxLength = 220
    const message = el('p')
    message.setAttribute('role', 'alert')
    const selected = new Map(), resolutions = new Map()
    let table, mapping, settings, plans, filter = '', busy = false
    const report = error => {
      message.textContent = error.message || 'Akci nelze dokončit.'
      message.scrollIntoView({ block: 'nearest' })
    }
    function show(step, ...content) {
      const steps = el('ol')
      ;['Soubor a práva', 'Přiřazení polí', 'Porovnání', 'Kontrola návrhů'].forEach((label, i) => {
        const li = el('li', el('span', i < step ? '✓' : String(i + 1)), label)
        if (i === step) li.setAttribute('aria-current', 'step')
        steps.append(li)
      })
      message.textContent = ''
      ui.replaceChildren(steps, message, ...content)
      if (step > 0) {
        const heading = ui.querySelector('h2')
        heading.tabIndex = -1
        heading.focus()
      }
    }

    function start() {
      table = mapping = plans = settings = undefined
      selected.clear()
      resolutions.clear()
      filter = ''
      attachment.value = ''
      const enabled = () => permission.checked && source.value.trim() && proof.value.trim() &&
        rights[0].box.checked && Date.parse(checkedAt.value+'Z') <= Date.now()
      function update() {
        attachment.disabled = !enabled()
        if (attachment.disabled) attachment.value = ''
      }
      for (const element of [permission, source, proof, checkedAt, rights[0].box]) element.oninput = update
      update()
      const next = button('Načíst do náhledu', async () => {
        if (!enabled()) return report(new Error('Doplňte zdroj, doklad i datum kontroly a potvrďte práva k příjmu i online zobrazení.'))
        next.disabled = true
        try {
          const file = attachment.files[0]
          const data = await readCSV(file)
          if (!enabled() || attachment.files[0] !== file) return
          table = parseCSV(data, separator.value)
          mapping = mapHeaders(table.headers, allowed)
          settings = { archived, resolutions, areaId: area.value, source: source.value.trim(),
            verified: permission.checked, proof: proof.value.trim(), checkedAt: new Date(checkedAt.value+'Z').toISOString(),
            rights: Object.fromEntries(rights.map(v => [v.key, v.box.checked])) }
          mapColumns()
        } catch (error) { report(error) }
        finally { next.disabled = false }
      }, true)
      show(0, el('h2', 'Vlastní databáze'),
        el('p', 'Pouze ověřená data bez osobních údajů. Soubor zůstane v tomto okně.'),
        grid(el('label', 'Oblast', area), el('label', 'Veřejná citace zdroje', source),
          el('label', 'Interní doklad o oprávnění', proof), el('label', 'Kdy jste údaje ověřili · UTC', checkedAt)),
        el('fieldset', el('legend', 'Povolená použití'),
          ...rights.map(v => el('label', v.box, v.title))),
        el('label', permission, 'Mám právo zpracovat tuto sadu. Ověřil(a) jsem pravost údajů i jejich původ.'),
        grid(el('label', 'Oddělovač', separator), el('label', 'CSV v UTF-8 • do 1 MiB a 100 řádků', attachment)),
        el('p', 'Záhlaví pro nové cesty: id;kind;parentId;name;grade;scale;length. U změn stačí ID a měněná pole.'),
        next)
    }
    function mapColumns() {
      selected.clear()
      resolutions.clear()
      const selectors = table.headers.map((header, i) => {
        const list = select([['', 'Vynechat'], ...fields.filter(k => allowed.includes(k)).map(k => [k, labels[k]])], mapping[i])
        list.onchange = () => { mapping[i] = list.value }
        return el('label', header, list, el('small', 'Ukázka: ', table.rows[0][i].slice(0, 60) || '—'))
      })
      show(1, el('h2', 'Přiřazení sloupců'),
        el('p', 'Prázdné hodnoty ani vynechané sloupce nic nemažou. Neznámé údaje a odstranění řešte jednotlivě v editoru.'),
        grid(...selectors), el('hr'),
        grid(el('label', 'Desetinná značka', decimal), el('label', 'Jednotka rozměrů', units),
          el('label', 'Výchozí doložená stupnice', scale)),
        el('footer', button('Zpět k souboru', start), button('Porovnat s katalogem', () => {
          Object.assign(settings, { decimal: decimal.value, units: units.value, scale: scale.value.trim() })
          recalculate()
        }, true)))
    }
    function recalculate() {
      try {
        plans = reviewRows(table, mapping, records, settings)
        filter = ''
        selected.clear()
        compare()
      } catch (error) { report(error) }
    }
    const choices = () => plans.filter(p => selected.has(p.row)).map(p => ({ row: p.row, fields: selected.get(p.row) }))
    const caption = () => 'Vybráno řádků ' + selected.size + ' z ' + plans.length + ' · polí ' +
      [...selected.values()].reduce((count, keys) => count + keys.size, 0)
    function compare() {
      const filters = select([['', 'Všechny výsledky'], ...Object.entries(states).map(([value, name]) =>
        [value, name + ' (' + plans.filter(p => p.status === value).length + ')'])], filter)
      filters.onchange = () => { filter = filters.value; compare() }
      const total = el('strong')
      total.setAttribute('aria-live', 'polite')
      const next = button('Zkontrolovat výběr', () => {
        try { confirmSelection(selectedItems(plans, choices())) } catch (error) { report(error) }
      }, true)
      function update() {
        total.textContent = caption()
        next.disabled = !selected.size
      }
      update()
      const list = el('div')
      for (const plan of plans.filter(p => !filter || p.status === filter)) {
        const pick = input('checkbox')
        pick.setAttribute('aria-label', 'Zahrnout řádek ' + plan.row)
        pick.disabled = !editable(plan)
        pick.checked = selected.has(plan.row)
        const badge = el('span', states[plan.status])
        badge.className = 'batch-' + plan.status
        const summary = el('summary', el('b', plan.row + ' · ' + (plan.id || 'Bez ID')),
          el('strong', plan.item?.name || plan.message), badge)
        const detail = el('details', summary)
        if (plan.message) detail.append(el('p', plan.message))
        if (plan.candidates) {
          const resolve = el('div')
          for (const target of plan.candidates) resolve.append(button('Párovat s ' + target.id, () => {
            resolutions.set(plan.row, { target: target.id })
            recalculate()
          }))
          resolve.append(button('Samostatná položka', () => {
            resolutions.set(plan.row, { separate: true })
            recalculate()
          }))
          detail.append(el('p', 'Rozhodnutí zruší předchozí výběr. Odůvodněte ho při závěrečné kontrole.'), resolve)
        }
        if (editable(plan)) {
          const boxes = new Map()
          const mandatory = key => !contentKey(key) || (!plan.old && ['id', 'kind', 'parentId', 'name'].includes(key))
          function sync() {
            const keys = selected.get(plan.row) ?? new Set()
            pick.checked = !!keys.size
            pick.indeterminate = !!keys.size && keys.size !== plan.keys.length
            for (const [key, box] of boxes) box.checked = keys.has(key)
            update()
          }
          pick.onchange = () => {
            if (pick.checked) selected.set(plan.row, new Set(plan.keys))
            else selected.delete(plan.row)
            sync()
          }
          const diff = el('table', el('thead', el('tr', ...['Pole', 'Katalog', 'Návrh'].map(h => el('th', h)))))
          const body = el('tbody')
          for (const key of plan.keys) {
            const box = input('checkbox')
            boxes.set(key, box)
            box.disabled = mandatory(key)
            box.onchange = () => {
              const keys = selected.get(plan.row) ?? new Set()
              const group = [...pairs[0], 'visibility'].includes(key) ? [...pairs[0], 'visibility'] :
                pairs[1].includes(key) ? pairs[1] : [key]
              for (const k of group.filter(k => plan.keys.includes(k))) {
                if (box.checked) keys.add(k)
                else keys.delete(k)
              }
              if (keys.size && [...keys].some(contentKey)) {
                plan.keys.filter(mandatory).forEach(k => keys.add(k))
                selected.set(plan.row, keys)
              } else selected.delete(plan.row)
              sync()
            }
            body.append(el('tr', el('td', el('label', box, labels[key] ?? provenance[key])),
              el('td', String(plan.old?.[key] ?? 'Bez údaje')), el('td', String(plan.item[key]))))
          }
          diff.append(body)
          const uses = Object.entries(permissions).filter(([k]) => plan.item.rights[k]).map(([, title]) => title)
          detail.append(el('p', 'Oprávnění: ', uses.join(' · '), '. Zdroj: ', plan.item.source), diff)
          sync()
        }
        list.append(el('article', pick, detail))
      }
      show(2, el('h2', 'Porovnání před importem'), el('p', 'Rozbalte řádek pro výběr polí. Zdroj sady je součástí výběru.'),
        el('label', 'Výsledek', filters), list, total, el('footer', button('Zrušit dávku', start), button('Zpět k přiřazení', mapColumns), next))
    }
    function confirmSelection(items) {
      const accepted = input('checkbox')
      const back = button('Změnit výběr', compare)
      const send = button('Vytvořit návrhy (' + items.length + ')', async () => {
        if (busy) return
        if (!reason.value.trim() || !accepted.checked) return report(new Error('Uveďte důvod a potvrďte výběr.'))
        busy = true
        back.disabled = send.disabled = accepted.disabled = reason.disabled = true
        try {
          const decisions = [...resolutions].filter(([row]) => selected.has(row))
            .map(([row, v]) => row + ' → ' + (v.target || 'samostatně')).join(', ')
          const explanation = [reason.value.trim(), decisions].filter(Boolean).join(' · ')
          validate(explanation.length <= 500, 'Protokol párování je dlouhý. Zkraťte důvod nebo rozdělte dávku.')
          const batchId = await selectionId(items, explanation)
          await onSubmit(items, { batchId, reason: explanation })
          const result = plans.map(p => el('li', p.row + ' · ' + p.id + ' — ' +
            (selected.has(p.row) ? 'Návrh přijat' : editable(p) ? 'Vynecháno' : p.message || states[p.status])))
          show(3, el('h2', 'Uloženo jako návrhy'), el('p', 'Veřejný katalog zůstává beze změny. Pokračujte v revizích.'),
            el('ul', ...result))
          attachment.value = ''
          table = mapping = plans = settings = undefined
          selected.clear()
          resolutions.clear()
        } catch (error) { report(error) }
        finally {
          busy = false
          back.disabled = send.disabled = accepted.disabled = reason.disabled = false
        }
      }, true)
      const picked = plans.filter(p => selected.has(p.row)).map(p => el('li', p.row + ' · ' + p.item.name + ' — ' +
        [...selected.get(p.row)].map(k => (labels[k] ?? provenance[k]) + ' = ' + p.item[k]).join(' · ')))
      show(3, el('h2', 'Kontrola návrhů'), el('strong', caption()), el('ul', ...picked),
        el('p', 'Doklad: ', proof.value, '. Zveřejnění vyžaduje samostatnou kontrolu.'),
        el('label', 'Důvod importu a párování', reason),
        el('label', accepted, 'Potvrzuji výběr a oprávnění pro všechny uvedené položky.'),
        el('footer', back, send))
    }
    start()
  }
  return { readCSV, parseCSV, mapHeaders, reviewRows, selectedItems, selectionId, mountImport }
})()
