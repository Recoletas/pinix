import { projectWorld } from './worldRecords.js'
import { locationOf, placeIndex } from './readingAtlas.js'
import { pieces, matches } from './readingPositions.js'
import { suggest, visibleClues } from './readingClues.js'
import { atOffset } from './textIndex.js'
import { readThrough } from './deviceBooks.js'
import { worldGraph } from '../community/worldGraph.js'
import { worldComposition } from '../community/worldComposition.js'

export function sections(text, spans) {
  const parts = new Map()
  const list = text.chapters
  for (const [start, end] of spans) {
    for (let i = atOffset(list, start); i <= atOffset(list, end - 1); i++) {
      const ch = list[i]
      const title = !ch
        ? list.length
          ? '开篇'
          : '正文'
        : start <= ch.offset && ch.offset + ch.title.length <= end
          ? ch.title
          : '第 ' + (i + 1) + ' 章'
      if (!parts.has(i)) {
        const prev = parts.get(i - 1)
        parts.set(i, {
          id: String(i),
          title,
          start: Math.max(start, ch?.offset || 0),
          gap: parts.size ? !prev || prev.end < start : start > 0,
        })
      } else if (start > parts.get(i).end) parts.get(i).gap = true
      parts.get(i).end = Math.min(end, list[i + 1]?.offset ?? end)
    }
  }
  return parts
}

function evidence(item, chapter, body, base, index, word) {
  const { id, title } = chapter
  const hits = item.trail.get(id) || { count: 0 }
  const prior = body.slice(Math.max(0, index - 23), index).replace(/^[\uDC00-\uDFFF]/u, '')
  const after = body.slice(index + word.length, index + word.length + 36).replace(/[\uD800-\uDBFF]$/u, '')
  const offset = base + index
  const before = prior.slice(prior.lastIndexOf('\n') + 1)
  const tail = after.split('\n', 1)[0]
  const hit = {
    offset,
    end: offset + word.length,
    word,
    title,
    before: (prior === before && index > prior.length ? '…' : '') + before,
    after: tail + (tail === after && !/[。？！…”.!?」』]$/u.test(tail || word) ? '…' : ''),
  }
  hits.count++
  hits.first ??= hit
  hits.last = hit
  item.trail.set(id, hits)
  item.first ??= hit
  item.last = hit
  item.at = id
  item.count++
  return hit
}

function entities(row, include) {
  const exchange = row.kind === 'event' && row.object && (row.item || row.via.length)
  const left =
    row.kind === 'place'
      ? 'place'
      : row.kind === 'rule' || (row.kind === 'event' && !exchange)
        ? 'concept'
        : 'person'
  include({ name: row.subject, kind: left })
  if (row.object && ['alias', 'relation', 'place', 'event'].includes(row.kind))
    include({ name: row.object, kind: left })
  if (row.place) include({ name: row.place, kind: 'place' })
  if (row.item) include({ name: row.item, kind: 'concept' })
}

function links(records, names, text) {
  const result = []
  for (const c of records.slice().reverse()) {
    const a = names.get(c.subject),
      b = names.get(c.object)
    if (
      c.kind === 'identity' &&
      c.status === '明示' &&
      a &&
      (!a.identity || (!a.identity.confirmed && c.confirmed))
    )
      a.identity = c
    if (!a || !b || a === b || c.status !== '明示' || !['relation', 'event', 'place'].includes(c.kind))
      continue
    const hit =
      c.sources.find((s) => s.quote.includes(c.subject) && s.quote.includes(c.object)) || c.sources.at(-1)
    const referenceFirst = locationOf(c)
    result.push({
      a: referenceFirst ? b.id : a.id,
      b: referenceFirst ? a.id : b.id,
      at: String(atOffset(text.chapters, hit.offset)),
      label: c.action,
      text: hit.quote,
      paragraph: hit.offset,
      end: hit.end,
      directed: true,
      suggested: !c.confirmed,
      change: c.id,
    })
  }
  return result
}

export async function bookWorld(text, book, end, term, signal, compare, state) {
  const spans = readThrough(book.ranges, end)
  const parts = sections(text, spans)
  const chapters = [...parts.values()]
  const choices = compare ? new Map() : visibleClues(book, end, state?.owner)
  const world = await projectWorld(text, book, compare ? null : state, end, signal)
  for (const [name, c] of world.merges) choices.set(name, c)
  const hidden = [...choices.values()].filter((c) => c.kind === 'hidden')
  const lines = []
  const found = compare ? [] : await suggest(text, spans, signal, lines)
  const directions = lines.filter((l) => l.kind === 'place')
  const rules = lines.filter((l) =>
    l.kind === 'rule' && !hidden.some((h) => l.quote.includes(h.name)) &&
    ![...world.removed, ...world.records].some((r) =>
      r.kind === 'rule' && r.sources.some((s) => s.offset < l.end && l.offset < s.end),
    ),
  )
  const names = new Map()
  function include({ name, kind }) {
    const choice = choices.get(name)
    if (!name) return
    if (!choice && names.get(name)?.kind === 'concept' && kind !== 'concept') names.get(name).kind = kind
    if (choice?.kind === 'hidden' && term !== name) return
    if (!names.has(name))
      names.set(name, { name, id: name, kind: choice?.kind || kind, count: 0, trail: new Map() })
  }
  for (const clue of choices.values()) include(clue)
  for (const line of directions.slice(-16)) {
    include({ name: line.subject, kind: 'place' })
    include({ name: line.object, kind: 'place' })
  }
  if (term) include(found.find((c) => c.name === term) || { name: term, kind: 'concept' })
  for (const item of found.slice(0, 24)) include(item)
  for (const place of found.filter((c) => c.kind === 'place').slice(0, 8)) include(place)
  // Bound the match set when a long-running book has hundreds of historic
  // entries. Its archive remains searchable by the literal spelling.
  for (const row of world.records.slice(-16)) entities(row, include)
  for (const { name, as, kind } of choices.values()) {
    if (as && !names.has(as)) include({ name: as, kind })
    if (as && names.has(as) && names.has(name)) names.set(name, names.get(as))
  }
  if (compare) include({ name: compare, kind: 'concept' })
  const words = [...names.keys()].sort((a, b) => (a === term ? -1 : b === term ? 1 : b.length - a.length))
  const pairs = new Map()
  let tail = ''
  const together = new Map()
  let group
  if (words.length)
    for await (const { page, first } of pieces(text, spans, signal)) {
      if (first) {
        tail = ''
        together.clear()
      }
      const body = tail + page.body
      const base = page.from - tail.length
      let last = tail.length
      for (const { index, word } of matches(page, tail, words)) {
        if (!term && index < last && index >= tail.length) continue
        const offset = index + base
        const i = atOffset(text.chapters, offset)
        const ch = text.chapters[i]
        if (ch && offset < ch.offset + ch.title.length) continue
        const current = parts.get(i)
        const item = names.get(word)
        if (item.last?.end > offset) continue
        const hit = evidence(item, current, body, base, index, word)
        if (compare) continue
        if (body.slice(last, index).includes('\n')) together.clear()
        last = index + word.length
        if (!together.size) group = offset
        for (const [a, prev] of together) {
          if (a === item.id || prev.end > offset) continue
          const key = [a, item.id].sort().join('\n') + '\n' + group
          const quote =
            hit.end - prev.offset <= 70
              ? prev.before + body.slice(prev.offset - base, hit.end - base) + hit.after
              : ''
          // Keep separate occurrences, including identical words on different lines.
          if (pairs.has(key)) continue
          pairs.set(key, {
            a,
            b: item.id,
            at: current.id,
            paragraph: prev.offset,
            end: prev.end,
            text: quote,
          })
        }
        together.set(item.id, hit)
      }
      if (body.slice(last).includes('\n')) together.clear()
      tail = body.slice(-160)
    }
  const objects = [...new Set(names.values())].filter((n) => n.count)
  const sites = placeIndex(directions, world, names)
  const observations = links(world.records, names, text)
  const archive = { objects, facts: [], pictures: [], observations }
  const graph = worldGraph(archive, [...pairs.values()].reverse())
  const moment = { chapter: chapters.at(-1), entry: names.get(term) }
  const plan = worldComposition(archive, moment, graph)
  return { objects, graph, chapters, plan, spans, hidden, choices, names, term, world, sites, rules }
}
