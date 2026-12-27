import { atOffset } from './textIndex'
import { pieces, matches } from './readingPositions'
import { queryTerms } from './studyEvidence'

// Names are from the reader's current projection. Merge matching spellings
// locally, without sending the index or an alias list to the model.
function termsFor(question, names) {
  const groups = new Map()
  function add(word) {
    if (groups.has(word) || groups.size >= 16 || !word) return
    const group = names.get(word)
    groups.set(word, group || word)
    if (group)
      for (const [other, entry] of names) {
        if (entry === group && groups.size < 16) groups.set(other, group)
      }
  }
  for (const m of question.matchAll(/[「“"]([^」”"\n]{1,32})[」”"]/gu)) add(m[1])
  const keys = [...names.keys()].filter((k) => question.includes(k)).sort((a, b) => b.length - a.length)
  for (const name of keys) if (!keys.some((other) => other !== name && other.includes(name))) add(name)
  const clean = question.replace(
    /最早|最先|第一次|上次|上一次|原来|后来|之前|以前|现在|最后|为什么|为何|出现|发生|变化|提到|碰面|交给|给了|谁|在哪|说过|有没|没有|他们|她们|哪里|究竟|在|把|又|跟/gu,
    ' ',
  )
  for (const word of queryTerms(clean)) if (!keys.some((k) => k.includes(word))) add(word)
  return groups
}

// "上次" refers to a paragraph before the one on screen. The paragraph may
// straddle file blocks, but the search must stop at a gap in reading history.
async function beforeCurrent(text, spans, end, signal) {
  const [left, right] = spans.at(-1)
  if (right !== end) return spans
  let line = end,
    started = false
  while (line > left) {
    signal.throwIfAborted()
    const from = Math.max(left, line - 8192)
    const body = await text.slice(from, line)
    const visible = started ? body : body.trimEnd()
    if (visible) started = true
    line = from + visible.lastIndexOf('\n') + 1
    if (line > from) break
  }
  const earlier = spans.slice(0, -1)
  if (line > left) earlier.push([left, line])
  return earlier
}

// Keep a bounded number of offsets per subject even for a name repeated
// thousands of times. Only read the selected fragments a second time.
export async function questionSources(text, spans, parts, end, question, names, signal) {
  const groups = termsFor(question, names)
  const terms = [...groups.keys()]
  const first = /最早|最先|初次|第一次|最初/.test(question)
  const previous = !first && /上次|上一次|此前|之前/.test(question)
  const compare = /变化|变了|前后|后来|对比|区别|不一样/.test(question)
  const exchange = /交给|送给|递给|转交|还给|托付/.test(question)
  const slots = new Map()
  let tail = '',
    span = -1
  const ranges = previous ? await beforeCurrent(text, spans, end, signal) : spans
  for await (const { page, first: start } of pieces(text, ranges, signal)) {
    if (start) {
      tail = ''
      span++
    }
    const [left, right] = ranges[span]
    const body = tail + page.body
    const base = page.from - tail.length
    const hits = matches(page, tail, terms)
    const limit = base + body.length
    // Only peek ahead for a hit near the cut. Never index the lookahead or
    // include it in the next tail, which would shift all following offsets.
    const context =
      limit < right && hits.length && hits.at(-1).index >= body.length - 224
        ? body + (await text.slice(limit, Math.min(right, limit + 192)))
        : body
    let until = -1
    for (const { word, index } of hits) {
      if (index < until) continue
      const offset = base + index
      const i = atOffset(text.chapters, offset)
      const ch = text.chapters[i]
      const part = parts.get(i)
      const floor = Math.max(left, ch ? ch.offset + ch.title.length : 0)
      if (offset < floor || offset + word.length > part.end) continue
      const newline = context.indexOf('\n', index)
      const lineEnd = newline < 0 ? context.length : newline
      const from = Math.max(floor, offset - 128, base + body.lastIndexOf('\n', index) + 1)
      const to = Math.min(right, part.end, base + lineEnd, offset + word.length + 192)
      until = to - base
      const sentence = context.slice(from - base, until)
      const included = terms.filter((t) => sentence.includes(t))
      const targets = new Set(included.map((t) => groups.get(t)))
      const action = exchange && /交给|递给|送给|转交|还给|托付|交到|递到/.test(sentence)
      const score = targets.size * 2 + Number(action)
      const row = { from, to, title: part.title, words: included, score }
      for (const target of targets) {
        const items = slots.get(target) || { first: row, best: row }
        if (score > items.best.score || (!first && score === items.best.score)) items.best = row
        items.last = row
        slots.set(target, items)
      }
    }
    tail = body.slice(-192)
  }
  const selected = []
  const order = compare
    ? ['first', 'last', 'best']
    : first
      ? ['first', 'best']
      : previous
        ? ['last']
        : ['best', 'last']
  for (const key of order)
    for (const id of new Set(groups.values())) {
      const item = slots.get(id)?.[key]
      if (!item || selected.length >= 6 || selected.some((s) => s.from < item.to && s.to > item.from))
        continue
      selected.push(item)
    }
  if (!selected.length) throw Error('已读段落里没找到。试试用「」标出人名或书中的原词。')
  selected.sort((a, b) => a.from - b.from)
  for (const source of selected) {
    signal.throwIfAborted()
    source.raw = await text.slice(source.from, source.to)
    if (/^[\uDC00-\uDFFF]/u.test(source.raw)) {
      source.raw = source.raw.slice(1)
      source.from++
    }
    if (/[\uD800-\uDBFF]$/u.test(source.raw)) {
      source.raw = source.raw.slice(0, -1)
      source.to--
    }
  }
  return selected
}
