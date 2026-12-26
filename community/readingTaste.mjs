import { isCentral } from './discovery.mjs'

// Editorial decisions are edition-specific. Never infer a category from private
// manuscript text, a future chapter, or another edition of an author's work.
const moods = new Map()
for (const [label, ids] of [
  ['一物两用', 'ascension classic-pass classic-feast'],
  ['寻踪', 'classic-valley classic-cricket'],
  ['怪客上门', 'hogsmeade-mending horse-at-dawn droid-memory'],
  ['不可能的物证', 'tomorrow winter beika-owl baker-street-tea bronze-negative express-ticket liyue-invoice'],
  ['迟到的归还', 'hibernation-ticket owl-post garden-key'],
  ['熟人间的默契', 'table conan-birthday shire-shortcut karasuno-gym'],
]) {
  for (const id of ids.split(' ')) moods.set(id + '-1', label)
}
export const moodOf = (book) => book?.sample && moods.get(book.version)

const day = 86400000
export function recordTaste(trail = [], version, choice, now = Date.now()) {
  const prior = trail.filter((entry) => entry.at > now - 30 * day)
  if (choice === 'read' && prior.some((entry) => entry.version === version)) return prior
  const next = prior.filter((entry) => entry.version !== version)
  if (choice !== 'undo') next.unshift({ version, choice, at: now })
  return next.slice(0, 24)
}

// Match projected identities. A passing appearance or a name shared by two
// unrelated books is not evidence of a shared character.
function common({ source, publicIds, mood }, item) {
  if (mood && mood === moodOf(item)) return [mood, 1]
  let link
  for (const entity of item.entities || []) {
    if (!isCentral(entity) || !publicIds.has(entity.id)) continue
    if (entity.kind === 'relationship') {
      link = entity
      break
    }
    if (!link || (link.kind !== 'person' && entity.kind === 'person')) link = entity
  }
  if (link) return [link.name, 1]
  if (source.world === item.world) return ['同一世界', 0.8]
  const tag = source.tags.find((t) => item.tags.includes(t))
  if (tag) return [tag, 0.75]
  const fandom = source.fandoms.find((f) => item.fandoms.includes(f))
  if (fandom) return [fandom, 1 / 3]
}

// Cards belong to this response. Recompute from scratch on every pass so
// repeated refreshes, a pause or an undo cannot compound a previous score.
export function applyTaste(feed, prefs, { now = Date.now(), signals } = {}) {
  const byVersion = new Map(feed.map((item) => [item.version, item]))
  const trail = (prefs.trail || []).filter((e) => byVersion.has(e.version) && e.at > now - 30 * day)
  // Each event's decay and public identities are shared by every candidate.
  const active = prefs.paused ? [] : trail.map(({ version, choice, at }) => {
    const source = byVersion.get(version)
    return {
      source,
      choice,
      mood: moodOf(source),
      publicIds: new Set(source.entities?.filter(isCentral).map((entity) => entity.id)),
      weight: choice === 'less' ? -32 : choice === 'more' ? 24 : 9,
      decay: 1 + Math.max(0, now - at) / (7 * day),
    }
  })
  const avoided = new Set(trail.filter((e) => e.choice === 'less').map((e) => e.version))
  for (const item of feed) {
    const scores = signals ? signals(item) : []
    if (item.featured) scores.push([14, '原作者精选'])
    let total = 0,
      best = 0,
      reason = ''
    if (avoided.has(item.version)) item.less = true
    else delete item.less
    for (const entry of active) {
      const { source, choice, weight, decay } = entry
      if (source === item) continue
      const match = common(entry, item)
      if (!match) continue
      const [name, factor] = match
      const points = Math.round((weight * factor) / decay)
      total += points
      if (points > best) {
        best = points
        reason = (choice === 'more' ? '想多看' : '读过') + '《' + source.title + '》 · ' + name
      }
    }
    const history = Math.min(32, Math.max(-48, total))
    item.score = scores.reduce((n, [value]) => n + value, history)
    // Compare the strongest individual reason, not a sum of weaker signals.
    if (history > 0) scores.push([Math.min(best, history), reason])
    scores.sort((a, b) => b[0] - a[0])
    item.reason = item.score > 0 ? scores[0][1] : ''
  }
  return trail
}
