import { chapterKey, library } from './privateLibrary'
import { scanLiteral } from '../authoring/authoringSearchText'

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

export function stoppingPoint(row, extended = false) {
  if (!row) return ''
  const { content } = row.value
  const end = row.cursor?.start ?? 0
  const before = content.slice(Math.max(0, end - 160), end).trim()
  if (extended && before) {
    const last = before.split('\n').filter((s) => s.trim()).slice(-2)
    return (last.at(-1).length >= 44 ? last.at(-1) : last.join('\n')).trim()
  }
  const paragraph = before ? before.split('\n').at(-1) : content.trimStart().slice(0, 160).split('\n', 1)[0]
  const sentences = paragraph.split(/(?<=[。？！][”’」』]?)(?![。？！’”」』])/u)
  return (before ? sentences.at(-1) : sentences[0]).trim()
}

// Search only the notes exposed by this view. A preview is not a complete
// draft, and opening notes one by one would disturb the writer's place.
export function findNotes(notes, term, signal) {
  return library.snapshot(async ({ read }) => {
    const hits = []
    for (const item of notes) {
      if (signal.aborted) break
      const row = (await read(item.key))?.value
      if (!row) continue
      const text = row.content
      const hit = scanLiteral(text, term).next().value
      if (!hit) continue
      const { start, end } = hit
      const preceding = text.slice(Math.max(0, start - 24), start)
      const before = Array.from(preceding).slice(-12).join('')
      hits.push({
        item,
        before: (start > before.length ? '…' : '') + before,
        match: hit.text,
        after: Array.from(text.slice(end, end + 80)).slice(0, 40).join(''),
        passage: { start, end, key: item.key, revision: row.revision },
      })
    }
    return hits
  })
}
