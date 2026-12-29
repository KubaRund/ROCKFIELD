const text = s => typeof s === 'string' && s.trim().length > 0
const permitted = (item, offline) => item?.rights?.online === true && (!offline || item.rights.offline === true)
const verified = item => item?.verified === true && item.demo !== true && item.synthetic !== true
const raster = /^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)[A-Za-z0-9+/]+={0,2}$/

function verifiedItem(item, kind, offline) {
  return item?.kind === kind && text(item.id) && item.demo === false && verified(item) &&
    text(item.source) && !/\bdemo\b|syntetick|synthetic/i.test(item.source) &&
    text(item.checkedAt) && Date.parse(item.checkedAt) <= Date.now() &&
    (item.expiresAt == null || Date.parse(item.expiresAt) > Date.now()) && permitted(item, offline)
}

// The server checks private proof before publication. A light sync contains no image.
function viewable(photo, offline) {
  return verified(photo) && permitted(photo, offline) && text(photo.author) && text(photo.license) &&
    text(photo.alt) && text(photo.src) && raster.test(photo.src)
}

export function availablePhotos(rock, offline = false) {
  if (!verifiedItem(rock, 'rock', offline) || !Array.isArray(rock.photos)) return []
  return rock.photos.filter(photo => viewable(photo, offline))
}

function validPoints(points) {
  return Array.isArray(points) && points.length >= 2 &&
    points.every(p => Array.isArray(p) && p.length === 2 &&
      p.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) &&
    points.some(([x, y]) => x !== points[0][0] || y !== points[0][1])
}

export function verifiedLines(photo, rock, routes, offline = false) {
  if (!verifiedItem(rock, 'rock', offline) || !viewable(photo, offline) ||
      !Array.isArray(photo.lines) || !Array.isArray(routes)) return []
  const byId = new Map()
  for (const route of routes) {
    if (route?.id) byId.set(route.id, byId.has(route.id) ? null : route)
  }
  return photo.lines.flatMap(line => {
    const route = byId.get(line?.routeId)
    if (!verifiedItem(route, 'route', offline) || route.parentId !== rock.id || !verified(line) ||
        (line.rights !== undefined && !permitted(line, offline)) || !validPoints(line.points)) return []
    return [{ route, points: line.points }]
  })
}

const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
export function viewport(factor, x, y, width, height) {
  const zoom = clamp(factor, 1, 5)
  const dx = (zoom - 1) * width / 2
  const dy = (zoom - 1) * height / 2
  return { zoom, x: clamp(x, -dx, dx), y: clamp(y, -dy, dy) }
}

function ui(tag, cls, text) {
  const el = document.createElement(tag)
  el.className = 'topo-' + cls
  if (text != null) el.textContent = text
  return el
}

function button(text, fn, label = text) {
  const el = ui('button', 'btn', text)
  el.type = 'button'
  if (label) el.setAttribute('aria-label', label)
  el.onclick = fn
  return el
}

function slider(label, min, max, step, value, fn) {
  const el = ui('input', 'range')
  Object.assign(el, { type: 'range', min, max, step, value })
  el.setAttribute('aria-label', label)
  el.oninput = () => fn(el.valueAsNumber)
  return el
}

function svg(tag, attrs, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val)
  if (text != null) el.textContent = text
  return el
}

const patterns = ['none', '9 6', '1 6', '10 5 1 5']
const colors = ['#BC421C', '#11624F', '#484796', '#803965']

function drawLine(layer, line, index, width, height, choose) {
  const color = colors[index % colors.length]
  const points = line.points.map(([x, y]) => [x * width, y * height])
  const group = svg('g', { 'data-route': line.route.id, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  for (const [stroke, weight] of [['white', 7], [color, 4], ['transparent', 22]]) {
    group.append(svg('polyline', {
      points: points.join(' '), stroke, fill: 'none', 'stroke-width': weight,
      'stroke-dasharray': stroke === color ? patterns[index % patterns.length] : 'none'
    }))
  }
  const x = clamp(points[0][0], 15, width - 15)
  const y = clamp(points[0][1], 15, height - 15)
  group.append(svg('circle', { cx: x, cy: y, r: 13, fill: color, stroke: 'white', 'stroke-width': 2 }),
    svg('text', { x, y: y + 5, fill: 'white', 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 'bold' }, index + 1))
  group.onclick = () => choose(line.route.id)
  layer.append(group)
}

function swatch(index) {
  const node = svg('svg', { width: 38, height: 14, 'aria-hidden': true })
  node.append(svg('path', { d: 'M3 7H35', stroke: colors[index % colors.length],
    'stroke-dasharray': patterns[index % patterns.length], 'stroke-width': 4, 'stroke-linecap': 'round' }))
  return node
}

// Compute pinch and drag from the same before/after pair, relative to the image centre.
function gestures(stage, read, move, locked) {
  const fingers = new Map()
  let dragged = false
  function pose() {
    const [a, b = a] = fingers.values()
    const rect = stage.getBoundingClientRect()
    return {
      x: (a.clientX + b.clientX - rect.left - rect.right) / 2,
      y: (a.clientY + b.clientY - rect.top - rect.bottom) / 2,
      span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    }
  }
  stage.onpointerdown = e => {
    if (!fingers.size) dragged = false
    if (locked() || e.button !== 0 || fingers.size >= 2) return
    e.target.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, e)
  }
  stage.onpointermove = e => {
    const start = fingers.get(e.pointerId)
    if (!start || locked()) return
    if (!dragged && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 4) return
    dragged = true
    const prev = pose()
    fingers.set(e.pointerId, e)
    const next = pose()
    const { zoom, x, y } = read()
    const factor = prev.span > 0 ? clamp(zoom * next.span / prev.span, 1, 5) : zoom
    move(factor, next.x + (x - prev.x) * factor / zoom, next.y + (y - prev.y) * factor / zoom)
  }
  stage.onlostpointercapture = stage.onpointerup = stage.onpointercancel = e => fingers.delete(e.pointerId)
  stage.addEventListener('click', e => { if (dragged) e.stopPropagation() }, true)
}

export function openTopo({ rock, routes = [], routeId, photoId, onSelect, offline = false }) {
  const opener = document.activeElement
  offline ||= !navigator.onLine
  const photos = availablePhotos(rock, offline)
  const dialog = ui('dialog', 'viewer')
  dialog.setAttribute('aria-label', 'Topo a fotografie')
  let selected = routeId
  let photo = photos.find(p => p.id === photoId) ??
    photos.find(p => verifiedLines(p, rock, routes, offline).some(l => l.route.id === selected)) ?? photos[0]
  const header = ui('div', 'header')
  const title = ui('div', 'title')
  title.append(ui('small', 'label', 'Topo · Bez navigace'), ui('strong', 'name', photos.length ? rock.name : 'Topo'))
  const close = button('Zavřít', () => dialog.close())
  close.autofocus = true
  header.append(title, close)
  dialog.append(header)
  const disconnected = () => {
    // All thumbnails and the visible overlay must retain permission in the new mode.
    if (!permitted(rock, true) || photos.some(p => !permitted(p, true)) ||
        routes.some(route => !permitted(route, true))) dialog.close()
  }
  window.addEventListener('offline', disconnected)
  let observer
  dialog.onclose = () => {
    window.removeEventListener('offline', disconnected)
    observer?.disconnect()
    dialog.remove()
    opener?.focus({ preventScroll: true })
    if (selected !== routeId) onSelect?.(selected)
  }
  document.body.append(dialog)
  dialog.showModal()
  if (!photo) {
    dialog.append(ui('p', 'notice', 'Chybí dostupné podklady. Vrať se k textovému seznamu.'))
    return dialog
  }

  const stage = ui('div', 'stage')
  const image = ui('img', 'img')
  image.draggable = false
  const layer = svg('svg', { class: 'topo-lines', 'aria-hidden': 'true' })
  const frame = ui('div', 'frame')
  frame.append(image, layer)
  const notice = ui('p', 'notice')
  notice.setAttribute('role', 'status')
  stage.append(frame, notice)
  const zoomBar = ui('div', 'bar')
  let view = viewport(1, 0, 0, 0, 0)
  let locked = false
  function move(zoom, x = view.x, y = view.y) {
    if (locked) return
    view = viewport(zoom, x, y, frame.clientWidth, frame.clientHeight)
    frame.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')'
    range.value = view.zoom
    range.setAttribute('aria-valuetext', Math.round(view.zoom * 100) + ' %')
    less.disabled = view.zoom === 1
    more.disabled = view.zoom === 5
    arrows.hidden = view.zoom === 1
  }
  const range = slider('Zvětšení', 1, 5, .01, 1, z => move(z))
  const less = button('−', () => move(view.zoom - .5), 'Oddálit')
  const more = button('+', () => move(view.zoom + .5), 'Přiblížit')
  const reset = button('Celek', () => move(1))
  const arrows = ui('div', 'bar')
  for (const [mark, name, x, y] of [['←', 'vlevo', 1, 0], ['↑', 'nahoru', 0, 1],
    ['↓', 'dolů', 0, -1], ['→', 'vpravo', -1, 0]]) {
    arrows.append(button(mark, () => move(view.zoom, view.x + 55 * x, view.y + 55 * y), 'Posunout výřez ' + name))
  }
  const lock = button('Zamknout', () => {
    locked = !locked
    lock.textContent = locked ? 'Odemknout' : 'Zamknout'
    lock.setAttribute('aria-label', lock.textContent + ' výřez')
    for (const control of [less, more, range, reset, ...arrows.children]) control.disabled = locked
    if (!locked) move(view.zoom)
  }, 'Zamknout výřez')
  zoomBar.append(less, range, more, reset)
  gestures(stage, () => view, move, () => locked)

  const tools = ui('div', 'bar')
  const label = ui('label', 'switch', 'Linie')
  const toggle = ui('input', 'toggle')
  toggle.type = 'checkbox'
  toggle.checked = true
  const opacity = slider('Krytí linií', .1, 1, .05, 1, v => { layer.style.opacity = v })
  toggle.onchange = () => {
    layer.style.display = toggle.checked ? '' : 'none'
    opacity.disabled = !toggle.checked
  }
  label.prepend(toggle)
  tools.append(label, opacity, lock)
  const legend = ui('div', 'legend')
  const strip = ui('div', 'thumbs')
  const source = ui('details', 'source')
  const credit = ui('p', 'credit')
  source.append(ui('summary', 'summary', 'Původ snímku'), credit)
  dialog.append(stage, zoomBar, arrows, tools, legend, strip, source)
  let lines = []
  function choose(id) {
    selected = id
    for (const node of [...legend.children, ...layer.children]) {
      node.setAttribute('aria-pressed', String(node.dataset.route === id))
    }
  }
  function fit() {
    if (!image.naturalWidth || !image.naturalHeight) return
    const scale = Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight)
    const w = Math.round(image.naturalWidth * scale)
    const h = Math.round(image.naturalHeight * scale)
    frame.style.width = w + 'px'
    frame.style.height = h + 'px'
    layer.replaceChildren()
    lines.forEach((line, i) => drawLine(layer, line, i, w, h, choose))
    choose(selected)
    move(view.zoom)
  }
  function show(next) {
    if (locked) lock.click()
    move(1)
    photo = next
    lines = verifiedLines(photo, rock, routes, offline)
    frame.hidden = true
    layer.replaceChildren()
    legend.replaceChildren()
    notice.textContent = 'Načítám snímek…'
    toggle.disabled = true
    opacity.disabled = true
    image.alt = photo.alt || 'Snímek skály'
    image.onload = () => {
      frame.hidden = false
      notice.textContent = ''
      if (!lines.length) legend.append(ui('p', 'notice', 'Snímek bez ověřených linií.'))
      lines.forEach(({ route }, i) => {
        const row = button(null, () => choose(route.id))
        row.dataset.route = route.id
        row.append(ui('b', 'number', i + 1), swatch(i), ui('span', 'route', route.name))
        legend.append(row)
      })
      toggle.disabled = !lines.length
      opacity.disabled = !lines.length || !toggle.checked
      fit()
    }
    image.onerror = () => { notice.textContent = 'Snímek nelze otevřít. Zkus jiný náhled nebo textový seznam.' }
    image.src = photo.src
    for (const [i, thumb] of [...strip.children].entries()) thumb.setAttribute('aria-pressed', String(photos[i] === next))
    const date = Date.parse(photo.takenAt)
    credit.textContent = 'Zdroj: ' + (photo.source || rock.source) + '\nAutor: ' + (photo.author || 'Bez údaje') + '\nLicence: ' + (photo.license || 'Bez údaje') +
      '\nPořízení: ' + (Number.isFinite(date) ? new Date(date).toLocaleDateString('cs-CZ', { timeZone: 'UTC' }) : 'Bez údaje')
  }
  photos.forEach((p, i) => {
    const thumb = button(null, () => show(p), 'Snímek ' + (i + 1) + ' · ' + (p.alt || 'Fotografie'))
    const preview = ui('img', 'preview')
    preview.src = p.src
    preview.alt = ''
    thumb.append(preview)
    strip.append(thumb)
  })
  observer = new ResizeObserver(fit)
  observer.observe(stage)
  show(photo)
  return dialog
}
