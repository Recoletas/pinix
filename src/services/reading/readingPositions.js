import { atOffset } from './textIndex.js'
import { candidates, namedActor } from './readingClues.js'
import { localLines } from './readingAtlas.js'
import { nameMarks } from './readingNames.js'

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

// A decoding owns its pages. Seal them at index boundaries so that extending
// the visible range only rescans the last incomplete block and new text.
const cache = new WeakMap()
const maxCharacters = 2_200_000
const pageBlocks = 12

function keep(pages, key, page) {
  pages.delete(key)
  pages.set(key, page)
  let size = 0
  for (const p of pages.values()) size += p.body.length
  while (size > maxCharacters || pages.size > 640) {
    const oldest = pages.keys().next().value
    size -= pages.get(oldest).body.length
    pages.delete(oldest)
  }
}

export async function* pieces(text, spans, signal) {
  if (!cache.has(text)) cache.set(text, new Map())
  const pages = cache.get(text)
  let started = performance.now()
  for (const [start, end] of spans) {
    let from = start
    while (from < end) {
      if (performance.now() - started > 16) {
        if (globalThis.scheduler?.yield) await globalThis.scheduler.yield()
        else await new Promise((resolve) => setTimeout(resolve, 0))
        started = performance.now()
      }
      signal?.throwIfAborted()
      let page = pages.get(from)
      const limit = page && from + page.body.length
      if (!page || (!page.sealed && limit < end)) {
        const next = (Math.floor(text.locate(from) / pageBlocks) + 1) * pageBlocks
        const until = Math.min(end, text.blocks[next]?.start ?? end)
        const body = await text.slice(from, until)
        if (body.length !== until - from) throw Error('本机书籍不完整，请重新导入。')
        signal?.throwIfAborted()
        const split = text.blocks[text.locate(until)]?.start
        const sealed = until === text.length || split === until
        if (!sealed && split > from) {
          page = { body: body.slice(0, split - from), from, sealed: true, positions: new Map() }
          keep(pages, split, { body: body.slice(split - from), from: split, positions: new Map() })
        } else page = { body, from, sealed, positions: new Map() }
        keep(pages, from, page)
      } else if (limit > end) {
        // A rewind can reuse bytes, never names or positions from later text.
        page = { body: page.body.slice(0, end - from), from, positions: new Map() }
      }
      yield { page, first: from === start }
      from += page.body.length
    }
  }
}

// Store offsets only. Context and aliases are re-evaluated for the current
// reading position. A cross-page match belongs to its final page.
export function matches(page, tail, words) {
  const result = []
  for (const word of words) {
    if (!word) continue
    if (tail && word.length > 1) {
      const n = word.length - 1
      const left = tail.slice(-n)
      const boundary = left + page.body.slice(0, n)
      for (let i = boundary.indexOf(word); i >= 0; i = boundary.indexOf(word, i + 1))
        result.push({ index: i + tail.length - left.length, word })
    }
    let positions = page.positions.get(word)
    if (!positions) {
      const found = []
      for (let i = page.body.indexOf(word); i >= 0; i = page.body.indexOf(word, i + word.length))
        found.push(i)
      positions = Uint32Array.from(found)
      if (positions.length <= 2048) {
        if (page.positions.size === 36) page.positions.delete(page.positions.keys().next().value)
        page.positions.set(word, positions)
      }
    }
    for (const i of positions) result.push({ index: i + tail.length, word })
  }
  return result.sort((a, b) => a.index - b.index)
}

// Keep only the short contexts where identical names may refer to different
// people. The next page may complete a name, but not across a gap.
async function* labelledPages(text, spans, signal) {
  let tail = ''
  for await (const { page, first } of pieces(text, spans, signal)) {
    if (first) tail = ''
    if (page.prefix !== tail) {
      page.prefix = tail
      page.lines = undefined
      page.marks = nameMarks(tail + page.body, page.from - tail.length).filter(
        (m) => m.offset + m.prefix.length + m.tail.length > page.from,
      )
    }
    tail = (tail + page.body).slice(-112)
    yield { page, first }
  }
}

export async function visibleNameMarks(text, spans, signal) {
  const marks = []
  for await (const { page } of labelledPages(text, spans, signal)) marks.push(...page.marks)
  return marks
}

export async function suggest(text, spans, signal, lines = [], marks = []) {
  const found = new Map()
  let depth = 0
  for await (const { page, first } of labelledPages(text, spans, signal)) {
    marks.push(...page.marks)
    if (first) depth = 0
    if (!page.lines || page.startDepth !== depth) {
      page.startDepth = depth
      page.lines = localLines(page, page.prefix, text, depth)
    }
    depth = page.lines.depth
    for (const line of page.lines.hits) {
      if (line.kind === 'route') {
        const name = line.person
        if (namedActor(name))
          found.set(name, { name, kind: 'person', offset: line.offset, score: (found.get(name)?.score || 0) + 3 })
      }
      lines.push(line)
    }
    if (!page.labels) {
      const { from, body } = page
      const names = new Map()
      let offset = from
      const add = (name, kind, score) => {
        const last = names.get(name)
        names.set(name, {
          name,
          kind: kind === 'concept' && last ? last.kind : kind,
          score: score + (last?.score || 0),
          offset,
        })
      }
      // Adjacent duplicate paragraphs count as hits, but are one naming context.
      let previous
      for (const row of body.split('\n')) {
        if (row !== previous && !/^\s*第.{1,10}[章节卷回]/u.test(row)) candidates(row, add)
        previous = row
        offset += row.length + 1
      }
      page.labels = [...names.values()]
    }
    for (const item of page.labels) {
      const prev = found.get(item.name)
      found.set(item.name, {
        ...item,
        kind: item.kind === 'concept' && prev ? prev.kind : item.kind,
        score: item.score + (prev?.score || 0),
      })
    }
  }
  const start = text.chapters[atOffset(text.chapters, (spans.at(-1)?.[1] || 0) - 1)]?.offset ?? 0
  return [...found.values()]
    .filter((n) => n.score >= 2)
    .sort((a, b) => rank(b) - rank(a) || b.offset - a.offset)
  function rank(item) {
    return Math.sqrt(item.score) + (item.kind === 'person' ? 1 : 0) + (item.offset >= start ? 3 : 0)
  }
}
