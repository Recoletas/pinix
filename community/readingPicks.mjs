import { sampleArt } from './sampleArt.mjs'
import { moodOf } from './readingTaste.mjs'

const selections = [
  { id: 'tomorrow', image: sampleArt.tomorrow, category: '都市悬疑', premiere: true },
  { id: 'ascension', image: sampleArt.ascension, category: '仙侠', premiere: true },
  { id: 'table', image: sampleArt.table, category: '市井生活', premiere: true },
  { id: 'classic-pass', image: sampleArt.rivers, category: '水浒传' },
  { id: 'classic-feast', image: sampleArt.heroes, category: '三国演义' },
  { id: 'classic-valley', image: sampleArt.spring, category: '山水' },
  { id: 'classic-cricket', image: sampleArt.lo, category: '聊斋志异' },
  {
    id: 'winter',
    image: sampleArt.cover,
    category: '工业奇幻',
    quote: '十二月的最后一天，有人送来一只不走的钟。',
  },
  {
    id: 'hogsmeade-mending',
    image: sampleArt.window,
    category: '短篇',
    quote: '“多比付了三个纳特，”他说，\n“是请您把洞往旁边挪一挪。”',
  },
  { id: 'horse-at-dawn', image: sampleArt.horse, category: '短篇' },
  { id: 'owl-post', image: sampleArt.marble, category: '书信' },
  { id: 'beika-owl', category: '推理' },
]

export const selection = (work) =>
  work.sample && work.version === work.id + '-1' && selections.find((s) => s.id === work.id)

export const classicalSelection = (work) => !!selection(work) && work.id.startsWith('classic-')

export function editorialOrder(work) {
  const pick = selection(work)
  if (!work.sample) return Number(!!work.cover)
  return inCatalogue(work) && pick ? selections.length + 1 - selections.indexOf(pick) : 0
}

// Retain links, saves and explicit searches for fixtures. Reader publications
// keep the preference of the person browsing, independent of their AI labels.
export const inCatalogue = (work) => !work.sample || work.ai !== 'generated' || !!selection(work)?.premiere
const topicOf = (row) => moodOf(row) || row.entities?.find((e) => e.kind === 'theme')?.id || row.tags[0]

// Separate discovery, other entries from the same world and rereads.
// Within discovery, give another author a chance before repeating one.
export function arrangeIssue(feed, temporary = false) {
  const rows = feed.filter((w) => inCatalogue(w) && (temporary || !w.less))
  const score = (w) => (temporary ? 0 : w.score || 0)
  rows.sort(
    (a, b) =>
      score(b) - score(a) || editorialOrder(b) - editorialOrder(a) || Date.parse(b.date) - Date.parse(a.date),
  )
  const worlds = new Set(),
    authors = new Set(),
    topics = new Set()
  const fresh = [],
    related = [],
    similar = [],
    reread = [],
    lowered = []
  for (const row of rows) {
    if (score(row) < 0) lowered.push(row)
    else if (!temporary && row.chapters.every((c) => c.read)) reread.push(row)
    else if (worlds.has(row.world)) related.push(row)
    else {
      worlds.add(row.world)
      const topic = topicOf(row)
      // One house credit covers independent genre samples in the opening issue.
      const key = selection(row)?.premiere ? row.id : row.authorId
      const repeat = authors.has(key) || (topic && topics.has(topic))
      if (repeat) similar.push(row)
      else {
        authors.add(key)
        if (topic) topics.add(topic)
        fresh.push(row)
      }
    }
  }
  // Hold one place for discovery if every first choice is a close match
  // or editorial example. Never use an excluded or downranked book here.
  const first = fresh.concat(similar)
  if (first.length > 4) {
    const head = first.slice(0, 4)
    const allFamiliar = head.every((w) => score(w) > 0)
    const allSamples = head.every((w) => w.sample)
    // A small library may have only editorial works, or only familiar
    // subjects. Do not lose the other kind of discovery in that case.
    let index = first.findIndex((w) => (!allFamiliar || score(w) === 0) && (!allSamples || !w.sample))
    if (index < 0 && allFamiliar && allSamples) {
      index = first.findIndex((w) => score(w) === 0)
      if (index < 0) index = first.findIndex((w) => !w.sample)
    }
    if (index >= 4) first.splice(3, 0, ...first.splice(index, 1))
  }
  return first.concat(related, reread, lowered)
}

// Deliberate browsing is not a vote. A round lasts only while this issue
// is mounted. Prefer unread, different worlds and motifs in ranked order.
export function nextCover(rows, current, shown, temporary = false) {
  if (!current) return
  const pool = rows.filter((r) => r.id !== current.id)
  if (!pool.length) return
  const unseen = pool.filter((r) => !shown.has(r.version))
  const round = unseen.length ? unseen : pool
  const fresh = round.filter((r) => temporary || (!(r.score < 0) && r.chapters.some((c) => !c.read)))
  const choices = fresh.length ? fresh : round
  const topic = topicOf(current)
  const book = choices.find((r) => r.world !== current.world && (!topic || topicOf(r) !== topic))
    || choices.find((r) => r.world !== current.world) || choices[0]
  return { book, reset: !unseen.length }
}

// Keep the cover fixed. Only the next three slots rotate; unpicked stories
// retain their editorial order and never repeat a title already on the shelf.
export function turnIssue(pool, turn, limit) {
  const seen = new Set()
  const books = []
  for (const book of pool) {
    if (seen.has(book.id)) continue
    books.push(book)
    seen.add(book.id)
  }
  if (!turn || books.length <= 4) return books.slice(0, limit)
  const lead = books.shift()
  const start = (turn * 3) % books.length
  const picks = [0, 1, 2].map((i) => books[(start + i) % books.length])
  return [lead, ...picks, ...books.filter((book) => !picks.includes(book))].slice(0, limit)
}
