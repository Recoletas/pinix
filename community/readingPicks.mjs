import { sampleArt } from './sampleArt.mjs'
import { moodOf } from './readingTaste.mjs'
import { isVisual } from './fandoms.mjs'

const selections = [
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
]

export const selection = (work) =>
  work.sample && work.version === work.id + '-1' && selections.find((s) => s.id === work.id)

export const classicalSelection = (work) => !!selection(work) && work.id.startsWith('classic-')

export const fullStory = work =>
  work.sample && work.kind === 'world' && work.source?.fullText === true

// A standalone post owns its edition, but that does not give it a world archive.
export const storyWorld = work => work.kind === 'world' && work.world === work.id &&
  work.hasArchive === true && (!work.source || work.source.worldArchive === true)

export function editorialOrder(work) {
  const pick = selection(work)
  if (!work.sample) return Number(!!work.cover)
  if (fullStory(work)) return selections.length + (storyWorld(work) ? 5 : 4)
  if (work.source) return selections.length + (work.cover ? 3 : 2)
  return inCatalogue(work) && pick ? selections.length + 1 - selections.indexOf(pick) : 0
}

// Retain links, saves and explicit searches for fixtures. Reader publications
// keep the preference of the person browsing, independent of their AI labels.
export const inCatalogue = (work) => !work.sample || work.ai !== 'generated' || selection(work)?.id === 'winter'
// A sourced issue replaces the bundled reader examples. Explicit searches,
// world archives and personal shelves still have access to the retained titles.
export function issueWorks(feed) {
  if (feed.some(fullStory)) return feed.filter(w => !w.sample || fullStory(w) || classicalSelection(w))
  return feed.filter(w => !w.source && inCatalogue(w))
}
const topicOf = (row) => moodOf(row) || row.entities?.find((e) => e.kind === 'theme')?.id || row.tags[0]

// Deal each IP or independent genre once before taking another from that group.
// Prefer illustrated entries on ties, without sacrificing higher-ranked work.
function varied(rows) {
  const groups = new Map()
  for (const w of rows) {
    const key = classicalSelection(w) ? '古典选读' : w.fandoms?.[0] || w.tags?.[0] || w.world
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(w)
  }
  const order = []
  while (groups.size) {
    for (const [key, group] of groups) {
      order.push(group.shift())
      if (!group.length) groups.delete(key)
    }
  }
  return order
}

// Separate discovery, other entries from the same world and rereads.
// Within discovery, give another author a chance before repeating one.
export function arrangeIssue(feed, temporary = false) {
  const rows = issueWorks(feed).filter((w) => temporary || !w.less)
  const score = (w) => (temporary ? 0 : w.score || 0)
  rows.sort(
    (a, b) =>
      score(b) - score(a) || editorialOrder(b) - editorialOrder(a)
      || (fullStory(a) && fullStory(b) && Number(!!b.cover) - Number(!!a.cover))
      || Date.parse(b.date) - Date.parse(a.date),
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
      const repeat = authors.has(row.authorId) || (topic && topics.has(topic))
      if (repeat) similar.push(row)
      else {
        authors.add(row.authorId)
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
  // Rotate the local selection by IP. Preserve real publication slots and
  // never promote a completed or downranked title into discovery.
  const stories = first.filter(fullStory)
  if (stories.length > 1) {
    const serial = stories.filter(w => storyWorld(w) && w.cover)
      .sort((a, b) => b.chapters.length - a.chapters.length)[0]
    const order = serial ? [serial] : []
    order.push(...varied(stories.filter(w => w !== serial)))
    let n = 0
    for (let i = 0; i < first.length; i++) if (fullStory(first[i])) first[i] = order[n++]
  }
  return first.concat(related, reread, lowered)
}

function rotate(rows, offset) {
  if (!rows.length) return []
  const start = offset % rows.length
  return [...rows.slice(start), ...rows.slice(0, start)]
}

// A swipe only browses this batch. Turning the issue advances all rows
// together without changing taste, reading position or archive membership.
export function turnIssue(pool, turn = 0, temporary = false) {
  const books = [...new Map(pool.map(w => [w.id, w])).values()]
  const curated = books.some(fullStory)
  const readable = books.filter(w => !isVisual(w.kind))
  const fresh = readable.filter(w => temporary || (!(w.score < 0) && w.chapters.some(c => !c.read)))
  const choices = fresh.length > 1 ? fresh : readable.length ? readable : books
  const count = Math.min(books.length >= 6 ? 3 : 2, Math.max(1, books.length - 1), choices.length)
  if (!curated) {
    const order = rotate(choices, turn * Math.min(count, Math.max(1, choices.length - 1)))
    const highlights = order.slice(0, count)
    return { highlights, shelf: [...new Set([...order, ...books])].filter(w => !highlights.includes(w)), curated }
  }

  // A featured work and every tile must have a chapter in the same reader.
  const classics = rotate(books.filter(classicalSelection), turn)
  const fiction = w => !classicalSelection(w) && (!w.fandoms?.length || storyWorld(w))
  const lead = rotate(choices.filter(fiction), turn)
  const fanWorks = varied(choices.filter(w => !fiction(w) && !classicalSelection(w))
    .sort((a,b) => Number(!!b.cover) - Number(!!a.cover)))
  const short = rotate(fanWorks, turn * (fanWorks.length > 2 ? 2 : 1))
  const first = lead.length > 1 ? lead[0] : rotate(choices, turn)[0]
  const highlights = [...new Set([first, short[0], lead.at(-1), ...lead, ...choices].filter(Boolean))]
    .slice(0, count)
  const local = lead.filter(w => !highlights.includes(w))
  const fan = short.filter(w => !highlights.includes(w))
  const picks = [local[0], fan[0], local[1] || classics[0], fan[1], local[2] || classics[0], fan[2]]
  // Keep every remaining title reachable via “继续浏览”, including uneven tails.
  const shelf = [...new Set([...picks, ...rotate(books, turn * 3)])]
    .filter(w => w && !highlights.includes(w))
  return { highlights, shelf, curated }
}
