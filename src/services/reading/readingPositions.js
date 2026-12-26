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
      signal.throwIfAborted()
      let page = pages.get(from)
      const limit = page && from + page.body.length
      if (!page || (!page.sealed && limit < end)) {
        const next = (Math.floor(text.locate(from) / pageBlocks) + 1) * pageBlocks
        const until = Math.min(end, text.blocks[next]?.start ?? end)
        const body = await text.slice(from, until)
        if (body.length !== until - from) throw Error('本机书籍不完整，请重新导入。')
        signal.throwIfAborted()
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
