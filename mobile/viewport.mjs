const bound = (n, low, high) => Math.min(high, Math.max(low, n))

// Fractional offsets use the same normalized frame as guide.groups.
export function panBy(view, dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return view
  const limit = .5 * view.zoom
  return {
    ...view,
    x: bound(view.x + dx, -limit, limit),
    y: bound(view.y + dy, -limit, limit)
  }
}

export function zoomAt(view, level, u = .5, v = .5) {
  if (!Number.isFinite(level)) return view
  const zoom = bound(level, .65, 3)
  const factor = 1 - zoom / view.zoom
  return panBy({ ...view, zoom }, (u - .5 - view.x) * factor, (v - .5 - view.y) * factor)
}

// Clamp interactive labels to the usable space. Stacking must not lose IDs.
export function layoutPins(groups, width, height, chipWidth, chipHeight) {
  const labels = []
  for (const {u, v, ids} of groups) {
    const x = bound(u * width, chipWidth / 2, width - chipWidth / 2)
    const y = bound(v * height, chipHeight / 2, height - chipHeight / 2)
    const stack = labels.find(l => Math.abs(x-l.x) < chipWidth + 6 && Math.abs(y-l.y) < chipHeight + 8)
    if (stack) stack.ids.push(...ids)
    else labels.push({ x, y, ids: [...ids] })
  }
  return labels
}
