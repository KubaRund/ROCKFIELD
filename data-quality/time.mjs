// UTC, whole seconds or milliseconds. Reject Date.parse's silent rollover.
export function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(value))
    throw new Error('invalid time')
  const ms = Date.parse(value)
  const canonical = value.length === 20 ? value.slice(0, -1) + '.000Z' : value
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== canonical)
    throw new Error('invalid time')
  return ms
}

function phase(rule, now) {
  if (!rule || rule.verified !== true || rule.conflict !== false ||
      ![rule.source, rule.text].every(v => typeof v === 'string' && v.trim())) return 'unverified'
  try {
    const t = instant(now)
    const start = instant(rule.from)
    const end = instant(rule.until)
    if (t < instant(rule.checkedAt) || t >= instant(rule.reviewAt) || end <= start) return 'unverified'
    if (t >= end) return 'expired'
    return t < start ? 'upcoming' : 'current'
  } catch {
    return 'unverified'
  }
}

// Already authorised warnings stay visible even when the clock or evidence fails.
export function assessRestrictions(rules, now) {
  const notices = (rules ?? []).map(rule => ({ ...rule, phase: phase(rule, now) }))
  const known = notices.length > 0 && notices.every(n => ['current', 'upcoming'].includes(n.phase))
  return { state: known ? 'documented' : 'unverified', notices }
}
