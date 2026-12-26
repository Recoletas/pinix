import { pieces, suggest, visibleClues } from './readingClues.js'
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

export async function bookWorld(text, book, end, term, signal, compare) {
  const spans = readThrough(book.ranges, end)
  const parts = sections(text, spans)
  const chapters = [...parts.values()]
  const choices = compare ? new Map() : visibleClues(book, end)
  const hidden = [...choices.values()].filter((c) => c.kind === 'hidden')
  const found = compare ? [] : await suggest(text, spans, signal)
  const names = new Map()
  function include({ name, kind }) {
    const choice = choices.get(name)
    if (choice?.kind === 'hidden' && term !== name) return
    if (!names.has(name))
      names.set(name, { name, id: name, kind: choice?.kind || kind, count: 0, trail: new Map() })
  }
  if (term) include(found.find((c) => c.name === term) || { name: term, kind: 'concept' })
  for (const clue of choices.values()) include(clue)
  for (const item of found.slice(0, 24)) include(item)
  for (const { name, as, kind } of choices.values()) {
    if (as && !names.has(as)) include({ name: as, kind })
    if (as && names.has(as) && names.has(name)) names.set(name, names.get(as))
  }
  if (compare) include({ name: compare, kind: 'concept' })
  const words = [...names.keys()].sort((a, b) => (a === term ? -1 : b === term ? 1 : b.length - a.length))
  const pattern = words.map((s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('|')
  // A requested spelling can occur inside a longer place name. Scan the
  // alternatives in document order so that merged names keep the right trail.
  const re = new RegExp(term ? '(?=(' + pattern + '))' : '(' + pattern + ')', 'gu')
  const pairs = new Map()
  let tail = ''
  const together = new Map()
  if (words.length)
    for await (const { from, body: page, first } of pieces(text, spans, signal)) {
      if (first) {
        tail = ''
        together.clear()
      }
      const body = tail + page
      const base = from - tail.length
      if (compare) {
        // A literal request can be inside a longer place name or an alias.
        for (const word of [term, compare]) {
          for (
            let i = body.indexOf(word, Math.max(0, tail.length - word.length + 1));
            i >= 0;
            i = body.indexOf(word, i + word.length)
          ) {
            const index = atOffset(text.chapters, i + base)
            const heading = text.chapters[index]
            if (!heading || i + base >= heading.offset + heading.title.length)
              evidence(names.get(word), parts.get(index), body, base, i, word)
          }
        }
        tail = body.slice(-160)
        continue
      }
      let last = tail.length
      for (const match of body.matchAll(re)) {
        const { index, 1: word } = match
        if (index + word.length <= tail.length) continue
        const offset = index + base
        const i = atOffset(text.chapters, offset)
        const ch = text.chapters[i]
        if (ch && offset < ch.offset + ch.title.length) continue
        const current = parts.get(i)
        const item = names.get(word)
        if (item.last?.end > offset) continue
        const hit = evidence(item, current, body, base, index, word)
        if (body.slice(last, index).includes('\n')) together.clear()
        last = index + word.length
        for (const [a, prev] of together) {
          if (a === item.id || prev.end > offset) continue
          const key = [a, item.id].sort().join('\n')
          const quote =
            hit.end - prev.offset <= 70
              ? prev.before + body.slice(prev.offset - base, hit.end - base) + hit.after
              : ''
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
  const archive = { objects, facts: [], pictures: [] }
  const graph = worldGraph(archive, [...pairs.values()].reverse())
  const moment = { chapter: chapters.at(-1), entry: names.get(term) }
  const plan = worldComposition(archive, moment, graph)
  return { objects, graph, chapters, plan, spans, hidden, choices, names, term }
}
