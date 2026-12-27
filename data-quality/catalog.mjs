import { createHash } from 'node:crypto'
import { instant, assessRestrictions } from './time.mjs'

const channels = ['online', 'offline', 'print', 'share']
const kinds = ['area', 'sector', 'rock', 'route']
const labels = ['name', 'source', 'description', 'access', 'approach', 'descent',
  'orientation', 'material', 'protection', 'grade', 'scale','surface','terrain','routeType']
const fields = [...labels, 'id', 'kind', 'parentId', 'rights', 'demo', 'verified', 'revision', 'aliases',
  'height', 'length', 'gradeOrder', 'lat', 'lon', 'visibility', 'checkedAt', 'changedAt',
  'expiresAt', 'restrictions', 'photos','width','inclination','order']

// Exact JSON representation, including field order. The registry must be trusted separately.
export function digest(data) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex')
}

export function requireValid(condition, code) {
  if (!condition) throw new Error(code)
}

export function shape(row, keys) {
  requireValid(row && typeof row === 'object' && Object.getPrototypeOf(row) === Object.prototype &&
    Object.keys(row).every(key => keys.includes(key)), 'unexpected field or object')
}

const text = v => typeof v === 'string' && v.trim().length > 0 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)
const validList = a => Array.isArray(a) && a.every(text) && new Set(a).size === a.length

function checkRights(rights) {
  shape(rights, [...channels,'export'])
  requireValid(!Object.hasOwn(rights,'export') || typeof rights.export === 'boolean', 'export rights')
  requireValid(channels.every(key => typeof rights[key] === 'boolean'), 'incomplete rights')
}

function checkRule(rule, time) {
  shape(rule, ['text', 'source', 'from', 'until', 'checkedAt', 'reviewAt', 'verified', 'conflict'])
  requireValid(text(rule.text) && text(rule.source) && typeof rule.verified === 'boolean' &&
    typeof rule.conflict === 'boolean', 'restriction evidence')
  for (const key of ['from', 'until', 'checkedAt', 'reviewAt'])
    if (rule[key] != null) instant(rule[key])
  if (rule.checkedAt != null) requireValid(instant(rule.checkedAt) <= time, 'future review')
  if (rule.from != null && rule.until != null)
    requireValid(instant(rule.from) < instant(rule.until), 'restriction interval')
  if (rule.checkedAt != null && rule.reviewAt != null)
    requireValid(instant(rule.checkedAt) < instant(rule.reviewAt), 'review interval')
}

function checkItem(item, time) {
  shape(item, fields)
  requireValid(text(item.id) && /^[a-zA-Z0-9_-]{1,80}$/.test(item.id) && kinds.includes(item.kind), 'id or kind')
  requireValid(item.demo === false && item.verified === true, 'verified non-demo item expected')
  requireValid(Number.isSafeInteger(item.revision) && item.revision > 0, 'revision')
  requireValid(text(item.name) && text(item.source), 'name and citation required')
  requireValid(!/\b(demo|synthetic|fixture)\b|syntetick|smyšlen/i.test(item.source), 'test source')
  checkRights(item.rights)
  requireValid(item.rights.online, 'public rights required')
  for (const key of labels) if (item[key] != null) requireValid(text(item[key]), 'invalid text')
  if (item.order != null) requireValid(Number.isSafeInteger(item.order) && item.order >= 0, 'order')
  if (item.inclination != null) requireValid(Number.isFinite(item.inclination) && Math.abs(item.inclination)<=180, 'angle')
  for (const key of ['height', 'length','width'])
    if (item[key] != null) requireValid(Number.isFinite(item[key]) && item[key] > 0, 'invalid measurement')
  if (item.aliases != null) requireValid(validList(item.aliases), 'aliases')
  if (item.gradeOrder != null)
    requireValid(text(item.scale) && validList(item.gradeOrder) && item.gradeOrder.length, 'grade order')
  if (item.lat != null || item.lon != null) {
    requireValid(item.kind === 'rock' && ['exact', 'approximate'].includes(item.visibility) &&
      Number.isFinite(item.lat) && Number.isFinite(item.lon) &&
      Math.abs(item.lat) <= 90 && Math.abs(item.lon) <= 180, 'invalid or private position')
  }
  if (item.visibility != null)
    requireValid(['exact', 'approximate', 'hidden'].includes(item.visibility), 'visibility')
  if (item.changedAt != null)
    requireValid(instant(item.changedAt) <= instant(item.checkedAt), 'source time')
  requireValid(instant(item.checkedAt) <= time, 'future check')
  if (item.expiresAt != null)
    requireValid(instant(item.expiresAt) > instant(item.checkedAt), 'expiry')
  if (item.restrictions != null) {
    requireValid(Array.isArray(item.restrictions), 'restrictions')
    for (const rule of item.restrictions) checkRule(rule, time)
  }
  if (item.photos != null) requireValid(Array.isArray(item.photos) && !item.photos.length, 'media requires review')
}

export function checkCatalog(items, at) {
  const time = instant(at)
  requireValid(Array.isArray(items), 'items')
  const rows = new Map()
  for (const item of items) {
    checkItem(item, time)
    requireValid(!rows.has(item.id), 'duplicate id')
    rows.set(item.id, item)
  }
  for (const item of rows.values()) {
    const parentKind = kinds[kinds.indexOf(item.kind) - 1]
    requireValid(parentKind ? rows.get(item.parentId)?.kind === parentKind : item.parentId === null, 'parent')
  }
  return rows
}

export function checkApproval(grant, row, time, checkedAt = row.checkedAt) {
  shape(grant, ['id', 'approved', 'authentic', 'source', 'locator', 'sourceVersion',
    'reviewer', 'checkedAt', 'holder', 'evidence', 'license', 'sha256', 'scope',
    'rights', 'from', 'until', 'creator', 'title', 'sourceUrl', 'changes'])
  requireValid(grant.approved === true && grant.source === row.source &&
    grant.authentic === true && text(grant.reviewer) && text(grant.locator) &&
    instant(grant.checkedAt) <= time && instant(grant.checkedAt) >= instant(checkedAt) &&
    text(grant.sourceVersion) && text(grant.holder) && text(grant.evidence) &&
    ['CC0-1.0', 'CC-BY-4.0'].includes(grant.license), 'approval evidence')
  requireValid(grant.sha256 === digest(row), 'approval digest')
  const credits = [grant.license, grant.holder]
  if (grant.license === 'CC-BY-4.0') {
    const url = URL.parse(grant.sourceUrl)
    requireValid(url?.protocol === 'https:' && !url.username && !url.password, 'public attribution URL')
    credits.push(grant.creator, grant.title, grant.sourceUrl, grant.changes,
      'https://creativecommons.org/licenses/by/4.0/')
  }
  const parts = row.source.split(' · ')
  requireValid(credits.every(v => text(v) && parts.includes(v)), 'public attribution')
  checkRights(grant.rights)
  requireValid(instant(grant.from) <= time && time < instant(grant.until), 'approval expired or pending')
}

export function checkRelease(items, approvals, { at, use }) {
  const rows = checkCatalog(items, at)
  const time = instant(at)
  requireValid(channels.includes(use) && Array.isArray(approvals), 'missing policy or unsupported output')
  const grants = new Map(approvals.map(a => [a.id, a]))
  requireValid(grants.size === approvals.length && grants.size === rows.size, 'approval set')
  const unverified = []
  let next = Infinity
  for (const row of rows.values()) {
    const grant = grants.get(row.id)
    checkApproval(grant, row, time)
    let area = row
    while (area.parentId != null) area = rows.get(area.parentId)
    requireValid(area.id === grant.scope, 'approval scope')
    requireValid(row.rights[use] && channels.every(k => !row.rights[k] || grant.rights[k]), 'rights denied')
    requireValid(!row.rights.export || grant.rights.export === true, 'export denied')
    requireValid(instant(row.checkedAt) <= time && time < instant(row.expiresAt), 'item expired')
    next = Math.min(next, instant(grant.until), instant(row.expiresAt))
    const result = assessRestrictions(row.restrictions, at)
    if (result.state === 'unverified') unverified.push(row.id)
    for (const rule of result.notices) {
      requireValid(instant(rule.checkedAt) <= instant(grant.checkedAt), 'newer rule needs review')
      requireValid(rule.source === grant.source, 'independent evidence required')
      requireValid(!rule.conflict && rule.verified && ['current', 'upcoming'].includes(rule.phase), 'review required')
      if (rule.phase === 'upcoming') next = Math.min(next, instant(rule.from))
      next = Math.min(next, instant(rule.reviewAt), instant(rule.until))
    }
  }
  return { count: rows.size, unverified, reviewAt: Number.isFinite(next) ? new Date(next).toISOString().replace('.000Z','Z') : null }
}
