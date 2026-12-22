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
