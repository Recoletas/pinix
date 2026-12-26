import { chapterKey } from './privateLibrary'

export function recent(entry) {
  return entry.opened || Date.parse(entry.updatedAt) || 0
}

// Chapter order follows the book. The last place written can be any chapter.
export function orderedBooks(heads) {
  const chapters = new Map(heads.filter((h) => h.kind === 'chapter').map((h) => [h.key, h]))
  return heads
    .filter((h) => h.kind === 'book' && h.chapterIds.length)
    .map((book) => {
      const rows = book.chapterIds.map((id) => chapters.get(chapterKey(book.id, id))).filter(Boolean)
      const last = rows.reduce((entry, c) => ((c.opened || 0) > (entry?.opened || 0) ? c : entry), rows[0])
      return { ...book, rows, last, count: rows.reduce((sum, c) => sum + c.count, 0) }
    })
    .sort((a, b) => recent(b.last || b) - recent(a.last || a))
}

export function stoppingPoint(row) {
  if (!row) return ''
  const { content } = row.value
  const end = row.cursor?.start ?? 0
  const before = content.slice(Math.max(0, end - 160), end).trim()
  const paragraph = before ? before.split('\n').at(-1) : content.trimStart().slice(0, 160).split('\n', 1)[0]
  const sentences = paragraph.split(/(?<=[。？！][”’」』]?)(?![。？！’”」』])/u)
  return (before ? sentences.at(-1) : sentences[0]).trim()
}
