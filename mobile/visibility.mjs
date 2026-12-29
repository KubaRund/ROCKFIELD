import {notice} from './guide.mjs'
// Recheck publication conditions at display time, including old local copies.
const kinds = ['area', 'sector', 'rock', 'route']
const hasText = value => typeof value === 'string' && value.trim().length > 0

export function visibleGuide(guide, now = Date.now()) {
  const permitted = new Map()
  const items = Array.isArray(guide.items) ? guide.items : []
  const duplicates = new Set()
  for (const item of items) {
    if (!item || item.demo !== false || item.synthetic === true || item.verified !== true ||
        !hasText(item.source) || /\bdemo\b|syntetick|synthetic/i.test(item.source) ||
        !hasText(item.name) || !hasText(item.id) ||
        !(Date.parse(item.checkedAt) <= now) || item.rights?.online !== true ||
        (guide.online !== true && item.rights.offline !== true)) continue
    if (permitted.has(item.id)) duplicates.add(item.id)
    permitted.set(item.id, item)
  }
  for (const id of duplicates) permitted.delete(id)

  const stale = new Set()
  function connected(record) {
    const id = record.id
    let level = kinds.indexOf(record.kind)
    if (level < 0) return false
    if (guide.reviewAt != null && !(Date.parse(guide.reviewAt) > now)) stale.add(id)
    while (true) {
      if (record.expiresAt != null && !(Date.parse(record.expiresAt) > now)) stale.add(id)
      if (level === 0) return record.parentId === null
      record = permitted.get(record.parentId)
      if (!record || record.kind !== kinds[--level]) return false
    }
  }

  return { ...guide, items: [...permitted.values()].filter(connected).map(record => {
    if (stale.has(record.id)) {
      const copy = {...record, stale:true, photos:[], rights:{...record.rights, print:false, share:false},
        restrictions:record.restrictions?.map(rule=>({...rule,verified:false}))}
      for (const key of ['lat','lon','access','approach','descent','protection','description','length','attributes']) delete copy[key]
      return copy
    }
    if (record.kind === 'rock' && ['exact', 'approximate'].includes(record.visibility) &&
        Number.isFinite(record.lat) && Number.isFinite(record.lon) &&
        Math.abs(record.lat) <= 90 && Math.abs(record.lon) <= 180) return record
    const { lat, lon, ...rest } = record
    return rest
  }) }
}

// Never suppress the original restriction text when freshness cannot be established.
export function isCurrent(chain, online, now = Date.now()) {
  return online === true && chain.length > 0 && chain.every(item =>
    item.verified === true && !item.stale && Date.parse(item.checkedAt) <= now &&
    (item.expiresAt == null || Date.parse(item.expiresAt) > now) &&
    !item.restrictions?.some(rule => notice(rule,true,now).status==='Neověřeno'))
}
