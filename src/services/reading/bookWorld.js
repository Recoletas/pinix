import { projectWorld } from './worldRecords.js'
import { locationOf, placeIndex } from './readingAtlas.js'
import { pieces, matches, suggest, sections } from './readingPositions.js'
import { splitActor, visibleClues } from './readingClues.js'
import { repeatedNames } from './readingNames.js'
import { atOffset } from './textIndex.js'
import { readThrough } from './deviceBooks.js'
import { worldGraph } from '../community/worldGraph.js'
import { worldComposition } from '../community/worldComposition.js'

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
    if (a?.homonym || b?.homonym) continue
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
  const marks = []
  const found = compare ? [] : await suggest(text, spans, signal, lines, marks)
  const directions = lines.filter((l) => l.kind === 'place')
  const routes = lines.flatMap((line) => {
    if (line.kind !== 'route') return []
    if (!splitActor.test(line.person)) return [line]
    const known = [line.person, line.person.slice(0, -1)].filter((name) =>
      (choices.get(name) || found.find((o) => o.name === name))?.kind === 'person',
    )
    return known.length === 1 ? [{ ...line, person: known[0] }] : []
  })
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
  // Show recent places on the overview, but resolve a selected name against
  // its own history. Old journeys must not disappear behind unrelated ones.
  const limit = 16
  const limited = directions.length > limit || routes.length > limit
  const related = (name) => name === term || choices.get(name)?.as === term
  const recent = (list, match) => (term && limited ? list.filter(match) : list).slice(-limit)
  for (const line of recent(directions, (l) => related(l.subject) || related(l.object))) {
    include({ name: line.subject, kind: 'place' })
    include({ name: line.object, kind: 'place' })
  }
  for (const line of recent(routes, (l) => related(l.person) || l.stops.some(related))) {
    const actor = found.find((c) => c.name === line.person && c.kind === 'person')
    if (actor) include(actor)
    for (const stop of line.stops) include({ name: stop, kind: 'place' })
  }
  if (term) include(found.find((c) => c.name === term) || { name: term, kind: 'concept' })
  for (const item of found.slice(0, 24)) include(item)
  for (const place of found.filter((c) => c.kind === 'place').slice(0, 8)) include(place)
  // Bound the match set when a long-running book has hundreds of historic
  // entries. Its archive remains searchable by the literal spelling.
  for (const row of world.records.slice(-16)) entities(row, include)
  for (const { as, kind } of choices.values()) if (as) include({ name: as, kind })
  for (const [name, hit] of repeatedNames(marks, names.keys())) {
    const obj = names.get(name)
    if (obj.kind === 'person') obj.homonym = hit
  }
  for (const { name, as } of choices.values()) {
    if (!as || !names.has(as) || !names.has(name)) continue
    if (names.get(as).homonym || names.get(name).homonym) continue
    names.set(name, names.get(as))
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
            hit.end - prev.offset <= 70 && prev.offset >= base
              ? prev.before + body.slice(prev.offset - base, hit.end - base) + hit.after
              : ''
          // Keep separate occurrences, including identical words on different lines.
          if (pairs.has(key) && (!quote || pairs.get(key).text)) continue
          pairs.set(key, {
            a,
            b: item.id,
            at: current.id,
            paragraph: prev.offset,
            end: quote ? hit.end : prev.end,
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
  const journeys = []
  for (const hit of routes) {
    const actor = names.get(hit.person)
    if (actor?.kind !== 'person' || !actor.count) continue
    const stops = hit.stops.map((name) => names.get(name))
    if (stops.some((s, i) => s?.kind !== 'place' || !s.count || s === stops[i - 1])) continue
    const at = String(atOffset(text.chapters, hit.offset))
    journeys.push({ actor, at, stops, hit })
  }
  const observations = links(world.records, names, text)
  const archive = { objects, facts: [], pictures: [], observations }
  const graph = worldGraph(archive, [...pairs.values()].reverse())
  const moment = { chapter: chapters.at(-1), entry: names.get(term) }
  const plan = worldComposition(archive, moment, graph)
  return { objects, graph, chapters, plan, spans, hidden, choices, names, term, world, sites, rules, journeys, limited }
}
