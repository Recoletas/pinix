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

// Only use the published opening or an explicit, visible tag. These cues can
// be added to the reader's draft without sharing a title or reading history.
const traits = [
  ['第一人称', '让当事人用第一人称讲，只写当时知道的事。', 'ascension table', 0.85],
  ['反常开局', '开篇两句就让一件平常事出了岔子。', 'tomorrow ascension'],
  ['市井人情', '从一笔小买卖写起，写出街坊的人情味。', 'table tomorrow'],
  ['循线追踪', '让每条线索引出一处新地方。', 'classic-valley classic-cricket'],
  ['对话开场', '用一句让人摸不着头脑的对白开场。', 'classic-pass classic-feast'],
  ['群像', '让三个人对同一件事各有打算。', null, 0.85],
  ['快节奏', '给主角一个时限，让事情一件紧接一件。'],
  ['多视角', '换一次视角，补上前一个人没看见的事。', null, 0.85],
].map(([name, text, ids, factor = 0.7]) => ({
  name,
  text,
  factor,
  editions: ids?.split(' ').map((id) => id + '-1'),
}))

function styles(book) {
  return traits.filter(
    (t) => (book.sample && t.editions?.includes(book.version)) || book.tags.includes(t.name),
  )
}

const day = 86400000
export function recordTaste(trail = [], version, choice, now = Date.now()) {
  const prior = trail.filter((entry) => entry.at > now - 30 * day)
  if (choice === 'read' && prior.some((entry) => entry.version === version)) return prior
  const next = prior.filter((entry) => entry.version !== version)
  if (choice !== 'undo') next.unshift({ version, choice, at: now })
  return next.slice(0, 24)
}

// Ranking and custom stories must agree about expiry, muting and weight.
export function tasteSources(feed, prefs, now = Date.now()) {
  const byVersion = new Map(feed.map((item) => [item.version, item]))
  return (prefs.trail || [])
    .filter((e) => byVersion.has(e.version) && e.at > now - 30 * day)
    .map((entry) => {
      const source = byVersion.get(entry.version)
      const strength = entry.choice === 'less' ? -32 : entry.choice === 'more' ? 24 : 9
      const weight = strength / (1 + Math.max(0, now - entry.at) / (7 * day))
      // A vote against one book doesn't reject every first-person narrator.
      return { entry, source, weight, styles: weight > 0 ? styles(source) : [] }
    })
}

// Match projected identities. A passing appearance or a name shared by two
// unrelated books is not evidence of a shared character.
function common({ source, publicIds, mood, styles }, item, matches) {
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
  const tag = source.tags.find((t) => item.tags.includes(t) && !matches.some((match) => match.name === t))
  if (tag) return [tag, 0.75]
  const style = styles.find((s) => matches.includes(s))
  if (style) return [style.name, style.factor]
  const fandom = source.fandoms.find((f) => item.fandoms.includes(f))
  if (fandom) return [fandom, 1 / 3]
}

// Cards belong to this response. Recompute from scratch on every pass so
// repeated refreshes, a pause or an undo cannot compound a previous score.
export function applyTaste(feed, prefs, { now = Date.now(), signals } = {}) {
  const recent = tasteSources(feed, prefs, now)
  const trail = recent.map(({ entry }) => entry)
  // Each event's decay and public identities are shared by every candidate.
  const active = prefs.paused
    ? []
    : recent.map(({ source, entry, styles, weight }) => ({
        source,
        choice: entry.choice,
        styles,
        weight,
        mood: moodOf(source),
        publicIds: new Set(source.entities?.filter(isCentral).map((entity) => entity.id)),
      }))
  const avoided = new Set(trail.filter((e) => e.choice === 'less').map((e) => e.version))
  for (const item of feed) {
    const scores = signals ? signals(item) : []
    if (item.featured) scores.push([14, '原作者精选'])
    let total = 0,
      best = 0,
      reason = ''
    if (avoided.has(item.version)) item.less = true
    else delete item.less
    const matches = active.length ? styles(item) : []
    for (const entry of active) {
      const { source, choice, weight } = entry
      if (source === item) continue
      const match = common(entry, item, matches)
      if (!match) continue
      const [name, factor] = match
      const points = Math.round(weight * factor)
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
