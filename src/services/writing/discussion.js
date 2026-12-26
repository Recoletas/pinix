import { scanLiteral, excerptFor } from '../authoring/authoringSearchText.js'
import { chapterKey, keyFor, library } from './privateLibrary.js'

// Only complete question/answer pairs are carried into a follow-up. Neither
// the outbound request nor its image, key or manuscript excerpts are logged.
export function followUp(turns) {
  const pairs = []
  let left = 3000
  for (const { question, answer } of turns.slice(-3).reverse()) {
    left -= question.length + answer.length
    if (left < 0) break
    pairs.unshift({ question, answer })
  }
  return pairs
}

// Snippets for the assistant end at paragraph boundaries. Retain the
// original hit for navigation, even when several terms share an excerpt.
function snippet(content, start, end) {
  const first = content.lastIndexOf('\n', start - 1) + 1
  const next = content.indexOf('\n', end)
  const last = next === -1 ? content.length : next
  let from = first,
    to = last
  if (last - first > 180) {
    from = Math.max(first, start - 46)
    to = Math.min(last, end + 72)
    if (/[\uDC00-\uDFFF]/u.test(content[from])) from++
    if (/[\uD800-\uDBFF]/u.test(content[to - 1])) to--
  }
  const excerpt = (from > first ? '…' : '') + content.slice(from, to) + (to < last ? '…' : '')
  return { excerpt, from, to, lead: Number(from > first), full: first === from && last === to }
}

export async function scanBook(chapter, terms, { limit, throughCurrent, signal, sent, group, allowed }) {
  const { bookId } = chapter
  return library.snapshot(async ({ read }) => {
    const book = (await read(keyFor('book', bookId)))?.value
    const at = book?.chapterIds.indexOf(chapter.id)
    if (!book || at < 0) throw Error('请重新打开这本作品。')
    const searches = terms.map((term) => ({ term, hits: [] }))
    const ids = throughCurrent ? [...book.chapterIds.slice(0, at).reverse(), chapter.id] : book.chapterIds
    for (const id of ids) {
      signal?.throwIfAborted()
      const pending = searches.filter((s) => s.hits.length <= limit)
      if (!pending.length) break
      if (allowed && !allowed.has(id)) continue
      const { value } = await read(chapterKey(bookId, id))
      const { content, title, revision } = value
      const snippets = []
      for (const { term, hits } of pending) {
        const used = group && new Set()
        for (const { start, end } of scanLiteral(content, term)) {
          if (id === chapter.id && sent && start >= sent.start && end <= sent.end) continue
          let view
          if (group) {
            view = snippets.find((s) => s.from <= start && end <= s.to)
            if (!view) {
              view = snippet(content, start, end)
              snippets.push(view)
            }
            if (used.has(view)) continue
            used.add(view)
          } else view = excerptFor(content, start, end)
          // The shared excerpt may contain other terms at different offsets.
          hits.push({ chapterId: id, title, revision, start, end, ...view })
          if (hits.length > limit) break
        }
      }
    }
    return searches
  })
}

export async function findInBook(chapter, query, limit, throughCurrent = false, { signal } = {}) {
  const [result] = await scanBook(chapter, [query], { limit, throughCurrent, signal })
  return result.hits
}

export async function readExcerpt(bookId, hit) {
  const chapter = await library.read(chapterKey(bookId, hit.chapterId))
  if (!chapter?.value || chapter.value.revision !== hit.revision)
    throw Error('引用的原文已更新，请重新查找。')
  const text = chapter.value.content
  // Keep the selected paragraph intact unless it exceeds the per-quote budget.
  const floor = text.lastIndexOf('\n', hit.start - 1) + 1
  const next = text.indexOf('\n', hit.end)
  const ceiling = next < 0 ? text.length : next
  let start = Math.max(floor, Math.min(hit.start - 500, ceiling - 1200))
  let end = Math.min(ceiling, start + 1200)
  if (/[\uDC00-\uDFFF]/u.test(text[start])) start++
  if (/[\uD800-\uDBFF]/u.test(text[end - 1])) end--
  const quote = text.slice(start, end)
  return {
    chapter,
    match: hit,
    passage: { chapterId: hit.chapterId, revision: hit.revision, title: hit.title, quote },
    leading: text.slice(Math.max(0, start - 180), start),
    trailing: text.slice(end, end + 180),
    start: hit.start - start,
    end: hit.end - start,
  }
}
