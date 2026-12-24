import { literalMatches, excerptFor } from '../authoring/authoringSearchText.js'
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

export async function findInBook(chapter, query, limit, throughCurrent = false, { signal, sent } = {}) {
  const bookId = chapter.bookId
  return library.snapshot(async ({ read }) => {
    const book = (await read(keyFor('book', bookId)))?.value
    if (!book?.chapterIds.includes(chapter.id)) throw Error('请重新打开这本作品。')
    const results = []
    const at = book.chapterIds.indexOf(chapter.id)
    // Show the closest preceding chapter first. Read only this book, never
    // private notes, the public feed or another book with the same title.
    const ids = throughCurrent ? [...book.chapterIds.slice(0, at).reverse(), chapter.id] : book.chapterIds
    for (const id of ids) {
      signal?.throwIfAborted()
      const { value } = await read(chapterKey(bookId, id))
      const { content, title, revision } = value
      for (const { start, end } of literalMatches(content, query)) {
        if (id === chapter.id && sent && start >= sent.start && end <= sent.end) continue
        results.push({ chapterId: id, title, revision, start, end, ...excerptFor(content, start, end) })
        if (results.length > limit) return results
      }
    }
    return results
  })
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
