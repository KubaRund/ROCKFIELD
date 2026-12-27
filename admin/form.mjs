// v1 has no duration discriminator. Keep the explicit permanent designation
// visible to every client rather than inferring it from a missing end.
const permanent = 'Trvalé omezení · '
const unknown = 'Neověřeno'
const future = 'Budoucí omezení'
const current = 'Platné omezení'

function duration(rule) {
  if (rule.until) return 'temporary'
  return rule.text?.startsWith(permanent) ? 'permanent' : 'unknown'
}

// Reject Date.parse's silent rollover, e.g. 30 February → 2 March.
function instant(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z$/.test(value)) return NaN
  const t = Date.parse(value)
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 16) !== value.slice(0, 16)) return NaN
  return t
}

function utc(value) {
  if (value == null || value === '') return null
  const time = instant(value)
  if (!Number.isFinite(time)) throw new Error('Zkontrolujte datum a čas v UTC.')
  return new Date(time).toISOString()
}

export function ruleStatus(rule, now = Date.now(), online = true) {
  if (!online || !Number.isFinite(now) || rule?.verified !== true || rule.conflict !== false ||
      !rule.text?.trim() || !rule.source?.trim() || !(instant(rule.checkedAt) <= now) ||
      !(now < instant(rule.reviewAt))) return unknown
  const start = instant(rule.from)
  if (!Number.isFinite(start)) return unknown
  if (duration(rule) !== 'permanent') {
    const end = instant(rule.until)
    if (!(start < end && now < end)) return unknown
  }
  return start > now ? future : current
}

function differentEnds(a, b) {
  const title = rule => rule.text?.replace(/^Trvalé omezení · /, '').trim()
    .replace(/\s+/g, ' ').toLocaleLowerCase('cs')
  if (!title(a) || title(a) !== title(b)) return false
  const end = rule => duration(rule) === 'permanent' ? Infinity : instant(rule.until)
  return end(a) !== end(b) && instant(a.from) < end(b) && instant(b.from) < end(a)
}

export function rulesSummary(rules, now = Date.now(), online = true) {
  const entries = (rules ?? []).map(rule => {
    const conflict = rule.conflict === true || rules.some(other => other !== rule && differentEnds(rule, other))
    return { rule, status: conflict ? unknown : ruleStatus(rule, now, online), conflict }
  })
  let status = future
  if (!entries.length || entries.some(entry => entry.status === unknown)) status = unknown
  else if (entries.some(entry => entry.status === current)) status = current
  return { entries, status, conflict: entries.some(entry => entry.conflict) }
}

export function readRule(draft, mode, now = Date.now()) {
  const content = draft.text.trim().replace(/^Trvalé omezení · /, '').trim()
  const source = draft.source.trim()
  if (!content) throw new Error('Popište místo, činnost a obsah omezení.')
  if (!source) throw new Error('Doplňte veřejnou citaci zdroje.')
  const rule = {
    text: mode === 'permanent' ? permanent + content : content,
    source, from: utc(draft.from), until: mode === 'temporary' ? utc(draft.until) : null,
    checkedAt: utc(draft.checkedAt), reviewAt: utc(draft.reviewAt),
    verified: draft.verified === true, conflict: draft.conflict === true
  }
  if (mode === 'temporary' && (!rule.from || !rule.until)) {
    throw new Error('Dočasné omezení vyžaduje začátek i konec.')
  }
  if (rule.until && rule.until <= rule.from) throw new Error('Konec musí následovat po začátku.')
  if (mode === 'permanent' && !rule.reviewAt) throw new Error('Naplánujte další kontrolu trvalého omezení.')
  if (instant(rule.checkedAt) > now) throw new Error('Poslední kontrola nemůže být v budoucnosti.')
  if (rule.checkedAt && rule.reviewAt && rule.reviewAt <= rule.checkedAt) {
    throw new Error('Termín další kontroly musí následovat po poslední kontrole.')
  }
  if (rule.verified && (mode === 'unknown' || rule.conflict || !rule.from || !rule.checkedAt || !rule.reviewAt)) {
    throw new Error('Pro ověření doložte trvání, začátek a obě kontroly a vyřešte případný rozpor.')
  }
  return rule
}

function element(tag, text, className) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (className) el.className = className
  return el
}

function action(text, style, handler) {
  const button = element('button', text, style)
  button.type = 'button'
  button.addEventListener('click', handler)
  return button
}

function format(time) {
  return Number.isFinite(instant(time)) ? time.replace('T', ' ').replace(/(:00)?(\.000)?Z$/, ' UTC') : 'Bez údaje'
}

function preview(root, rows) {
  const online = navigator.onLine !== false
  const { entries, status, conflict } = rulesSummary(rows, Date.now(), online)
  const panel = element('section', '', status === unknown ? 'warning' : 'card')
  panel.append(element('strong', 'Náhled průvodce · ' + status))
  if (!online) panel.append(element('p', 'Bez připojení. Ověřte aktuální stav u zdroje.'))
  if (!entries.length) panel.append(element('p', 'Omezení nejsou doložena. Ověřte přístup u zdroje.'))
  if (conflict) panel.append(element('p', 'Rozpor v podkladech. Prověřte všechny dotčené zdroje.'))
  for (const { rule, status, conflict } of entries) {
    const end = duration(rule) === 'permanent' ? 'bez konce' : format(rule.until)
    panel.append(
      element('p', (conflict ? 'Rozpor · ' : '') + status + ' · ' + (rule.text || 'Popis chybí')),
      element('div', 'Od ' + format(rule.from) + ' do ' + end),
      element('div', 'Zdroj · ' + (rule.source || 'Bez údaje')),
      element('div', 'Kontrola · ' + format(rule.checkedAt) + ' / další · ' + format(rule.reviewAt))
    )
  }
  root.replaceChildren(panel)
}

export function mountRules(root, { initial = [], onChange = () => {} } = {}) {
  const forms = element('div')
  const sample = element('div')
  sample.setAttribute('aria-live', 'polite')
  const rows = []
  function refresh() {
    preview(sample, rows.map(row => row.draft()))
  }
  function changed() {
    refresh()
    onChange()
  }

  function add(rule = {}) {
    const box = element('fieldset', '', 'card')
    const heading = element('legend', 'Omezení')
    const grid = element('div', '', 'grid')
    function field(container, label, value, type = 'text') {
      const holder = element('label', label)
      const input = element(type === 'textarea' || type === 'select' ? type : 'input')
      if (input.tagName === 'INPUT') input.type = type
      if (type === 'checkbox') input.checked = value === true
      else if (type === 'datetime-local') {
        input.step = 'any'
        input.value = value?.replace(/Z$/, '') ?? ''
      } else input.value = value ?? ''
      holder.append(input)
      container.append(holder)
      return input
    }
    const text = field(box, 'Místo, činnost a obsah omezení', rule.text?.replace(/^Trvalé omezení · /, ''), 'textarea')
    text.placeholder = 'Doložené místo, činnost a rozsah pravidla'
    const source = field(box, 'Veřejná citace zdroje', rule.source)
    const mode = field(box, 'Trvání podle zdroje', '', 'select')
    mode.add(new Option('Konec není znám', 'unknown'))
    mode.add(new Option('Dočasné', 'temporary'))
    mode.add(new Option('Trvalé podle dokladu', 'permanent'))
    mode.value = duration(rule)
    box.append(grid)
    const from = field(grid, 'Platí od (UTC)', rule.from, 'datetime-local')
    const until = field(grid, 'Do (UTC, bez koncového okamžiku)', rule.until, 'datetime-local')
    const checkedAt = field(grid, 'Poslední kontrola (UTC)', rule.checkedAt, 'datetime-local')
    const reviewAt = field(grid, 'Další kontrola do (UTC)', rule.reviewAt, 'datetime-local')
    const flags = element('div', '', 'row')
    const conflict = field(flags, 'Rozpor zdrojů', rule.conflict, 'checkbox')
    const verified = field(flags, 'Podklady ověřeny', rule.verified, 'checkbox')
    function sync() {
      until.disabled = mode.value !== 'temporary'
      verified.disabled = conflict.checked || mode.value === 'unknown'
      if (verified.disabled) verified.checked = false
    }
    sync()
    function timestamp(input) {
      return input.value ? input.value + 'Z' : null
    }
    const row = {
      heading,
      mode,
      draft: () => ({
        text: (mode.value === 'permanent' ? permanent : '') + text.value,
        source: source.value,
        from: timestamp(from), until: until.disabled ? null : timestamp(until),
        checkedAt: timestamp(checkedAt), reviewAt: timestamp(reviewAt),
        conflict: conflict.checked, verified: verified.checked
      })
    }
    box.addEventListener('input', event => {
      if (event.target !== verified) verified.checked = false
      sync()
      changed()
    })
    const remove = action('Odebrat z návrhu', 'danger', () => {
      if (!window.confirm('Odebrat toto omezení z návrhu? Před vydáním bude potřeba kontrola.')) return
      rows.splice(rows.indexOf(row), 1)
      box.remove()
      rows.forEach((item, index) => { item.heading.textContent = 'Omezení ' + (index + 1) })
      addButton.focus()
      changed()
    })
    flags.append(remove)
    box.append(flags)
    rows.push(row)
    heading.textContent = 'Omezení ' + rows.length
    forms.append(box)
    return text
  }

  const addButton = action('Přidat omezení', 'secondary', () => {
    add().focus()
    changed()
  })
  root.replaceChildren(
    element('p', 'Platí pro vybranou položku. Do popisu uveďte i rozsah a výjimky. Změnu zdroje evidujte u položky odděleně od kontroly.', 'muted'),
    forms, addButton, sample
  )
  for (const rule of initial ?? []) add(rule)
  refresh()
  return {
    read() {
      refresh()
      const rules = rows.map((row, i) => {
        try {
          return readRule(row.draft(), row.mode.value)
        } catch (error) {
          throw new Error('Omezení ' + (i + 1) + ' · ' + error.message)
        }
      })
      return rulesSummary(rules).entries.map(({ rule, conflict }) =>
        conflict ? { ...rule, conflict: true, verified: false } : rule)
    }
  }
}

// A photo's id identifies a particular raster. Only the server can publish a review.
const uses = { online: 'Zobrazení', offline: 'Offline', print: 'Tisk', share: 'Sdílení' }
const text = value => typeof value === 'string' ? value : ''
const uid = () => 'photo-' + crypto.randomUUID()
const isRaster = src => /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[\w+/]*={0,2}$/.test(src)
const clamp = n => Math.round(Math.min(1, Math.max(0, n)) * 100000) / 100000

export function createTopo(initial) {
  const photo = initial ?? {}
  return {
    id: text(photo.id) || uid(),
    src: isRaster(text(photo.src)) ? photo.src : '',
    author: text(photo.author),
    verified: photo.verified === true,
    proof: text(photo.proof),
    alt: text(photo.alt),
    license: text(photo.license),
    takenAt: text(photo.takenAt) || null,
    rights: Object.fromEntries(Object.keys(uses).map(key => [key, photo.rights?.[key] === true])),
    lines: Array.isArray(photo.lines) ? photo.lines.map(line => ({
      routeId: text(line.routeId),
      verified: line.verified === true,
      points: Array.isArray(line.points) ? line.points.map(p => [p?.[0], p?.[1]]) : []
    })) : []
  }
}

function validLine(line, routes) {
  return routes.some(r => r.id === line.routeId) && line.points.length >= 2 && line.points.length <= 500 &&
    line.points.every(([x,y]) => [x,y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) &&
    line.points.some(([x,y]) => x !== line.points[0][0] || y !== line.points[0][1])
}

function authorized(photo) {
  return photo?.verified === true && photo.rights?.online === true &&
    [photo.author, photo.license, photo.proof].every(s => text(s).trim())
}

function canPreview(photo, approved) {
  return authorized(photo) && authorized(approved) &&
    photo.id === approved.id && photo.src === approved.src
}

export function validateTopo(photo, routes) {
  const clean = createTopo(photo)
  if (!authorized(clean)) throw Error('Potvrďte pravost, oprávnění k zobrazení, autora, licenci a doklad.')
  if (clean.lines.length > 100) throw Error('Na jednom obrázku lze uložit nejvýše 100 linií.')
  if (!clean.src) throw Error('Vyberte podklad PNG nebo JPEG.')
  for (const [field, label] of [['author','autora'],['license','licenci'],['alt','alternativní text']]) {
    clean[field] = clean[field].trim()
    if (!clean[field]) throw Error('Doplňte ' + label + ' obrázku.')
  }
  if (clean.takenAt && !Number.isFinite(Date.parse(clean.takenAt))) {
    throw Error('Zkontrolujte datum pořízení obrázku.')
  }
  if (new Set(clean.lines.map(l => l.routeId)).size !== clean.lines.length) {
    throw Error('Na jednom obrázku použijte každou cestu pouze jednou.')
  }
  for (const [i, line] of clean.lines.entries()) {
    if (!validLine(line, routes)) throw Error('Linie ' + (i + 1) + ' vyžaduje cestu na této skále a alespoň dva různé body.')
  }
  return clean
}

export function previewLines(photo, routes, approved) {
  if (!canPreview(photo, approved)) return []
  return photo.lines.filter(line => line.verified && validLine(line, routes) &&
    approved.lines?.some(old => old.verified && old.routeId === line.routeId &&
      JSON.stringify(old.points) === JSON.stringify(line.points)))
}

export function replaceImage(photo, src) {
  Object.assign(photo, createTopo({ src }))
}

export function updatePoints(line, points) {
  line.points = points
  line.verified = false
}

export function movePoint([x,y], dx, dy) {
  return [clamp(x + dx), clamp(y + dy)]
}

export function pointOnImage(x, y, rect) {
  return [clamp((x - rect.left) / rect.width), clamp((y - rect.top) / rect.height)]
}

export function rasterType(bytes) {
  if ([255,216,255].every((v,i) => bytes[i] === v)) return 'image/jpeg'
  if ([137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return 'image/png'
  return null
}

// Some browsers attach an ICC profile even to the default sRGB canvas.
// Drop ancillary APP1–15 and comment segments before the first image scan.
export function stripJpegMetadata(src) {
  const raw = atob(src.split(',')[1])
  const fail = () => { throw Error('Nelze připravit kopii JPEG.') }
  if (!raw.startsWith('\xff\xd8')) fail()
  let out = raw.slice(0, 2)
  let pos = 2
  while (pos + 4 <= raw.length) {
    if (raw.charCodeAt(pos) !== 255) fail()
    const marker = raw.charCodeAt(pos + 1)
    if (marker === 0xda) return 'data:image/jpeg;base64,' + btoa(out + raw.slice(pos))
    const size = raw.charCodeAt(pos + 2) * 256 + raw.charCodeAt(pos + 3)
    const end = pos + 2 + size
    if (size < 2 || end > raw.length) fail()
    if (marker !== 0xfe && (marker < 0xe1 || marker > 0xef)) out += raw.slice(pos, end)
    pos = end
  }
  fail()
}

// Decode then re-encode. No original file names, EXIF, location or source URLs leave this view.
async function sanitized(file) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw Error('Vyberte soubor do 10 MB.')
  const type = rasterType(new Uint8Array(await file.slice(0, 8).arrayBuffer()))
  if (!type || (file.type && file.type !== type)) throw Error('Použijte obrázek PNG nebo JPEG.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 32000000) throw Error('Zmenšete podklad pod 32 megapixelů.')
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [.9,.78,.62,.48]) {
      const src = canvas.toDataURL('image/jpeg', quality)
      if (src.length <= 500000 && isRaster(src)) return stripJpegMetadata(src)
    }
    throw Error('Podklad je příliš velký. Zmenšete rozlišení obrázku.')
  } finally {
    bitmap.close()
  }
}

function el(tag, label, cls) {
  const node = document.createElement(tag)
  if (label != null) node.textContent = label
  if (cls) node.className = cls
  return node
}
function button(label, fn, disabled = false) {
  const node = el('button', label)
  node.type = 'button'
  node.disabled = disabled
  node.onclick = fn
  return node
}
function checkbox(label, checked, action) {
  const box = el('input')
  box.type = 'checkbox'
  box.checked = checked
  box.onchange = () => action(box.checked)
  const wrap = el('label', null, 'topo-check')
  wrap.append(box, label)
  return wrap
}
function svg(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val)
  return node
}

/**
 * Isolated editor for one v1 Item.photos[] member. Supply the published photo
 * separately in approved. Passing only a draft never unlocks the preview.
 */
export function mountTopo(root, { routes = [], initial, approved, onChange = () => {} } = {}) {
  const photo = createTopo(initial)
  const history = []
  let active = 0, selected = -1, insert = false, preview = false, busy = false
  let zoom = 1, locked = false, disposed = false
  const app = el('div', null, 'topo')
  const board = el('section', null, 'topo-box')
  const sidebar = el('section', null, 'topo-box')
  const notice = el('p', '', 'topo-notice')
  notice.setAttribute('role','status')
  const meta = el('div', null, 'topo-meta')
  const tools = el('div', null, 'topo-bar')
  const viewport = el('div', null, 'topo-viewport')
  const stage = el('div', null, 'topo-stage')
  const image = el('img')
  const overlay = svg('svg', { viewBox:'0 0 1000 1000', preserveAspectRatio:'none', 'aria-hidden':'true' })
  const markerLayer = el('div', null, 'topo-markers')
  const lineList = el('div', null, 'topo-lines')
  const editing = el('div', null, 'topo-edit')
  const changed = () => onChange(createTopo(photo))
  const current = () => photo.lines[active]
  const lineName = l => routes.find(r => r.id === l.routeId)?.name ?? 'Cesta mimo skálu'
  const upload = el('input')
  upload.type = 'file'
  upload.accept = 'image/png,image/jpeg'
  upload.setAttribute('aria-label','Vybrat podklad')
  upload.disabled = true
  const permission = checkbox('Ověřil/a jsem pravost snímku, původ, oprávnění k použití i k zákresu a ochranu osob a míst.', photo.verified, value => {
    photo.verified = value
    loadPhoto()
    changed()
  })
  const replace = button('Vyměnit podklad', () => {
    if (!confirm('Vyměnit podklad? Vznikne nová verze bez přenosu linií, údajů a práv.')) return
    replaceImage(photo, '')
    reset()
    buildMetadata()
    loadPhoto()
    changed()
  })
  const reset = () => {
    history.length = 0
    sidebar.hidden = false
    active = 0
    selected = -1
    preview = insert = locked = false
    zoom = 1
  }
  upload.onchange = async () => {
    const file = upload.files[0]
    upload.value = ''
    if (!file || busy || photo.src || !authorized(photo)) return
    busy = upload.disabled = true
    board.inert = sidebar.inert = true
    notice.textContent = 'Připravuji kopii bez metadat…'
    try {
      const src = await sanitized(file)
      if (disposed || !authorized(photo)) return
      photo.src = src
      reset()
      loadPhoto()
      changed()
    } catch (e) {
      notice.textContent = e instanceof DOMException ? 'Obrázek nelze načíst. Vyberte jiný soubor.' : e.message
    } finally {
      busy = board.inert = sidebar.inert = false
      upload.disabled = !authorized(photo)
    }
  }

  function buildMetadata() {
    meta.replaceChildren()
    const fields = {author:'Autor',license:'Veřejný zdroj a licence',proof:'Neveřejný doklad k fotografii',takenAt:'Datum pořízení',alt:'Alternativní text'}
    for (const [field, label] of Object.entries(fields)) {
      const wrap = el('label',label)
      const input = el('input')
      const date = field === 'takenAt'
      input.type = date ? 'date' : 'text'
      input.value = date ? photo.takenAt?.slice(0,10) ?? '' : photo[field]
      input.placeholder = date ? '' : 'Doplnit'
      input.oninput = () => {
        photo[field] = date ? (input.value ? input.value + 'T00:00:00.000Z' : null) : input.value
        if (['author','license','proof'].includes(field)) {
          photo.verified = false
          loadPhoto()
        }
        image.alt = photo.alt
        changed()
      }
      wrap.append(input)
      meta.append(wrap)
    }
    const rights = el('fieldset')
    rights.append(el('legend','Povolená použití'))
    for (const [key,label] of Object.entries(uses)) {
      rights.append(checkbox(label, photo.rights[key], value => {
        photo.rights[key] = value
        photo.verified = false
        loadPhoto()
        changed()
      }))
    }
    meta.append(rights, permission, el('small','Nezaškrtnuté použití je blokované. Při odebrání práv odeberte snímek a předejte změnu k okamžitému pozastavení.'))
  }

  function loadPhoto() {
    const ready = !!authorized({ ...photo, verified: true })
    const check = permission.querySelector('input')
    check.disabled = !ready
    check.checked = photo.verified && ready
    replace.hidden = !photo.src
    upload.hidden = !!photo.src
    upload.disabled = !authorized(photo)
    board.hidden = !photo.src || !authorized(photo)
    app.classList.toggle('topo-empty', board.hidden)
    if (board.hidden) {
      image.removeAttribute('src')
      notice.textContent = !authorized(photo) ?
        'Před otevřením obrázku vyplňte autora, zdroj, licenci a doklad. Potvrďte oprávnění k zobrazení a pravost.' :
        'Vyberte fotografii PNG nebo JPEG do 10 MB. Uložíme jen zmenšenou kopii bez původních metadat.'
      return
    }
    image.alt = photo.alt
    if (image.getAttribute('src') !== photo.src) image.src = photo.src
    refresh()
  }

  function remember() {
    history.push({ lines:structuredClone(photo.lines), active, selected })
    if (history.length > 30) history.shift()
  }
  function changeGeometry(points, index) {
    remember()
    updatePoints(current(), points)
    selected = index
    insert = false
    refresh()
    changed()
  }
  function undo() {
    const old = history.pop()
    photo.lines = old.lines
    active = old.active
    selected = old.selected
    insert = false
    refresh()
    changed()
  }
  function select(index, point = -1) {
    active = index
    selected = point
    insert = false
    refresh()
  }
  function addPoint(point) {
    const pts = current().points.slice()
    const index = insert && selected >= 0 ? selected + 1 : pts.length
    pts.splice(index, 0, point)
    changeGeometry(pts, index)
  }
  function move(dx, dy) {
    const pts = current().points.slice()
    pts[selected] = movePoint(pts[selected], dx, dy)
    changeGeometry(pts, selected)
    editing.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  }
  function swap(delta) {
    const pts = current().points.slice()
    const index = selected + delta
    pts.splice(index, 0, pts.splice(selected,1)[0])
    changeGeometry(pts, index)
    editing.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  }

  stage.onclick = event => {
    if (preview || !current() || !image.naturalWidth) return
    addPoint(pointOnImage(event.clientX, event.clientY, image.getBoundingClientRect()))
  }

  function draw() {
    const approvedLines = previewLines(photo, routes, approved)
    const visible = preview ? approvedLines : photo.lines
    viewport.hidden = preview && !canPreview(photo, approved)
    stage.style.width = (zoom * 100) + '%'
    viewport.classList.toggle('topo-locked', locked)
    overlay.replaceChildren()
    lineList.replaceChildren()
    markerLayer.replaceChildren()
    for (const line of visible) {
      const index = photo.lines.indexOf(line)
      const confirmed = approvedLines.includes(line)
      const color = confirmed ? '#14604a' : '#a1371e'
      const points = line.points.map(([x,y]) => x*1000 + ',' + y*1000).join(' ')
      if (points) {
        const path = { points, 'vector-effect':'non-scaling-stroke', fill:'none', 'stroke-linecap':'round' }
        overlay.append(svg('polyline',{...path,stroke:'#fff','stroke-width':8}),
          svg('polyline',{...path,stroke:color,'stroke-width':4,'stroke-dasharray':confirmed ? 'none' : '10 8'}))
      }
      const label = (index + 1) + ' · ' + lineName(line) + (confirmed ? ' · ověřeno' : line.verified ? ' · žádost o ověření' : ' · návrh')
      const row = preview ? el('span',label) : button(label, () => select(index))
      if (!preview) row.setAttribute('aria-pressed',String(index === active))
      lineList.append(row)
      line.points.forEach(([x,y], i) => {
        if (i !== 0 && (preview || index !== active)) return
        const title = lineName(line) + ' · bod ' + (i + 1)
        const marker = preview ? el('span') : button('',event => {event.stopPropagation(); select(index,i)})
        marker.className = 'topo-point'
        marker.style.left = (100 * x) + '%'
        marker.style.top = (100 * y) + '%'
        marker.style.background = color
        marker.title = title
        marker.setAttribute('aria-label', title)
        if (!i) marker.textContent = String(index + 1)
        if (i === selected && index === active && !preview) marker.classList.add('topo-chosen')
        markerLayer.append(marker)
      })
    }
    if (preview) {
      notice.textContent = viewport.hidden ? 'Tento podklad nemá potvrzenou verzi pro veřejné zobrazení.' :
        visible.length ? 'Veřejný náhled zobrazuje pouze beze změny převzaté ověřené linie.' : 'Bez ověřené linie. Zobrazí se jen obrázek.'
    } else {
      notice.textContent = !current() ? 'Vyberte cestu a přidejte linii. Fotografii lze uložit i bez linií.' :
        insert ? 'Kliknutím vložte bod za vybraný bod.' : 'Kliknutím do obrázku přidáte bod. Pro přesun vyberte bod v seznamu a použijte šipky.'
    }
  }

  function editLine() {
    editing.replaceChildren()
    if (preview) return
    const available = routes.filter(r => !photo.lines.some(l => l.routeId === r.id))
    const selectRoute = el('select')
    selectRoute.setAttribute('aria-label','Cesta pro novou linii')
    for (const route of available) selectRoute.append(new Option(route.name,route.id))
    if (available.length) {
      editing.append(selectRoute, button('Přidat linii', () => {
        remember()
        photo.lines.push({routeId:selectRoute.value,points:[],verified:false})
        select(photo.lines.length - 1)
        changed()
      }))
    } else if (!routes.length) {
      editing.append(el('small','Na této skále není žádná dostupná cesta.'))
    }
    const line = current()
    if (!line) return
    editing.append(el('h4', (active + 1) + ' · ' + lineName(line)))
    const points = el('div',null,'topo-bar')
    const vectors = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }
    line.points.forEach(([x,y],i) => {
      const node = button(String(i + 1), () => {
        select(active,i)
        editing.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
      })
      const title = 'Bod ' + (i + 1) + ' · ' + (100*x).toFixed(1) + ' %, ' + (100*y).toFixed(1) + ' %'
      node.setAttribute('aria-pressed',String(i === selected))
      node.setAttribute('aria-label',title)
      node.title = title
      node.onkeydown = e => {
        if (i !== selected || !Object.hasOwn(vectors,e.key)) return
        e.preventDefault()
        const step = e.shiftKey ? .01 : .001
        move(...vectors[e.key].map(n => n*step))
      }
      points.append(node)
    })
    editing.append(points, button('Přidat bod doprostřed', () => addPoint([.5,.5])))
    if (selected >= 0) {
      const controls = el('div',null,'topo-bar')
      for (const [label,dx,dy] of [['←',-1,0],['↑',0,-1],['↓',0,1],['→',1,0]]) {
        controls.append(button(label, () => move(dx*.01,dy*.01)))
      }
      controls.append(
        button('Dříve', () => swap(-1),selected === 0),
        button('Později', () => swap(1),selected === line.points.length-1),
        button(insert ? 'Zrušit vložení' : 'Vložit za bod', () => { insert = !insert; refresh() }),
        button('Odebrat bod', () => changeGeometry(line.points.filter((_,i) => i !== selected),-1)))
      editing.append(el('small','Bod ' + (selected+1) + ' · šipky posouvají o 0,1 %, se Shift o 1 %.'),controls)
    }
    editing.append(
      checkbox('Předložit linii k ověření', line.verified, value => {
        remember()
        line.verified = value
        refresh()
        changed()
      }),
      el('small','Zákres vydá až nezávislá kontrola. Změna bodů ruší žádost.'),
      button('Odebrat linii', () => {
        remember()
        photo.lines.splice(active,1)
        select(0)
        changed()
      }))
  }

  const opacity = el('input')
  opacity.type = 'range'
  opacity.min = '10'
  opacity.max = opacity.value = '100'
  opacity.setAttribute('aria-label','Krytí linií')
  opacity.oninput = () => { overlay.style.opacity = String(opacity.valueAsNumber / 100) }
  const opacityLabel = el('label','Krytí')
  opacityLabel.append(opacity)
  function refresh() {
    tools.replaceChildren(
      button('Zpět',undo, preview || !history.length),
      button('−', () => { zoom -= .5; refresh() }, zoom <= 1),
      button(Math.round(100*zoom) + ' %', () => { zoom = 1; refresh() }),
      button('+', () => { zoom += .5; refresh() }, zoom >= 4),
      button(locked ? 'Povolit posun' : 'Zamknout posun', () => { locked = !locked; refresh() }),
      opacityLabel,
      button(preview ? 'Zpět do editoru' : 'Veřejný náhled', () => { preview = !preview; refresh() }))
    sidebar.hidden = preview
    draw()
    editLine()
  }

  const importer = el('div',null,'topo-import')
  importer.append(notice, upload, replace)
  stage.append(image, overlay, markerLayer)
  viewport.append(stage)
  board.append(tools, viewport, lineList, editing)
  sidebar.append(el('h3','Původ a licence'), meta)
  app.append(importer,board,sidebar)
  root.replaceChildren(app)
  buildMetadata()
  loadPhoto()
  return {
    read() {
      if (busy) throw Error('Vyčkejte na přípravu podkladu.')
      return validateTopo(photo, routes)
    },
    destroy() {
      disposed = true
      app.remove()
      history.length = 0
    }
  }
}
