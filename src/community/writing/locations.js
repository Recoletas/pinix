import { chapterPrefix, chapterTitleOrdinal, chineseChapterNumber } from '../../services/writing/writingChapterLabels'
import { defaultWritingTitle } from '../../../shared/writingLanguage'

export function chapterLabel(title, index = 0) {
  const prefix = title.match(chapterPrefix)?.[0]
  const name = prefix ? title.slice(prefix.length).replace(/^[\s、:：.．-]+/u, '') : title
  const number = name && (prefix || (index ? '第' + chineseChapterNumber(index) + '章' : ''))
  return {
    number,
    ordinal: number && String(chapterTitleOrdinal(prefix) ?? index).padStart(2, '0'),
    name: name || title || '第 ' + index + ' 章',
  }
}
export function nextChapterTitle(chapters) {
  const last = chapters.at(-1)?.title || ''
  const number = chapterTitleOrdinal(last)
  return number && !/^第\s*\d/u.test(last)
    ? '第' + chineseChapterNumber(number + 1) + '章'
    : defaultWritingTitle('chapter', 'zh', (number || chapters.length) + 1)
}
export function locationFor(row) {
  const id = encodeURIComponent(row.id)
  return row.kind === 'note'
    ? '/writing/notes/' + id
    : '/writing/' + encodeURIComponent(row.bookId) + '/' + id
}
export function quickNote() {
  return { path: '/writing/notes/' + crypto.randomUUID(), query: { new: '1' } }
}
export const lastWritingRoute = 'pinix.lastWritingRoute'
export function recent(entry) {
  return entry.opened || Date.parse(entry.updatedAt) || 0
}
export function displayDate(entry) {
  const ms = Date.parse(entry.updatedAt)
  if (!ms) return ''
  const today = new Date(ms).toDateString() === new Date().toDateString()
  return new Date(ms).toLocaleString(
    'zh-CN',
    today ? { hour: '2-digit', minute: '2-digit' } : { month: 'short', day: 'numeric' },
  )
}
