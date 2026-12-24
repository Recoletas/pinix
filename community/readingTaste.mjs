// Editorial decisions are edition-specific. Never infer a category from private
// manuscript text, a future chapter, or another edition of an author's work.
const moods = new Map()
for (const [label, ids] of [
  ['怪客上门', 'hogsmeade-mending horse-at-dawn droid-memory'],
  ['不可能的物证', 'winter beika-owl baker-street-tea bronze-negative express-ticket liyue-invoice'],
  ['迟到的归还', 'hibernation-ticket owl-post garden-key'],
  ['熟人间的默契', 'conan-birthday shire-shortcut karasuno-gym'],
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

function common(a, b) {
  const mood = moodOf(a)
  if (mood && mood === moodOf(b)) return mood
  const tag = a.tags.find((t) => b.tags.includes(t))
  if (tag) return tag
  const theme = a.entities?.find((e) => e.kind === 'theme' && b.entities?.some((x) => x.id === e.id))
  return theme?.name
}

// Only the already projected, currently available cards may contribute evidence.
// Input cards belong to this response, never to the shared edition cache.
export function applyTaste(feed, prefs, now = Date.now()) {
  const byVersion = new Map(feed.map((row) => [row.version, row]))
  const trail = (prefs.trail || []).filter((e) => byVersion.has(e.version) && e.at > now - 30 * day)
  if (prefs.paused || !trail.length) return trail
  for (const item of feed) {
    let total = 0,
      best = 0,
      reason
    for (const { version, choice, at } of trail) {
      const source = byVersion.get(version)
      if (source === item) {
        if (choice === 'less') item.less = true
        continue
      }
      const match = common(source, item)
      const fandom = !match && source.fandoms.find((f) => item.fandoms.includes(f))
      if (!match && !fandom) continue
      const weight = choice === 'less' ? -32 : choice === 'more' ? 24 : 9
      const points = Math.round(weight / (fandom ? 3 : 1) / (1 + (now - at) / (7 * day)))
      total += points
      if (points > best) {
        best = points
        reason = (choice === 'more' ? '想多看' : '读过') + '《' + source.title + '》 · ' + (match || fandom)
      }
    }
    if (total > 0 && best > (item.score || 0)) item.reason = reason
    item.score = (item.score || 0) + Math.min(32, Math.max(-48, total))
  }
  return trail
}
