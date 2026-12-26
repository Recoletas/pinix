import { me, readingScope, temporary } from '../../shell/runtime/scope'

// Opaque topic/edition and reply ids only. Two circles share a single visit.
const key = () => 'pinix.topics:' + readingScope() + ':seen'
function visits() {
  return temporary.value ? [] : JSON.parse(localStorage.getItem(key()) || '[]')
}
export function lastVisit(item) {
  return visits().find((v) => v.version === item.version)
}
export function visitTopic(item, comment, chapter) {
  if (temporary.value) return
  const previous = visits()
  const at = previous.find((v) => v.version === item.version)
  const marker = {
    version: item.version,
    date: item.lastReply,
    chapter: chapter || at?.chapter,
    comment: comment || at?.comment,
  }
  localStorage.setItem(
    key(),
    JSON.stringify([marker, ...previous.filter((v) => v.version !== item.version)].slice(0, 60)),
  )
}
export function highlight(topics) {
  const seen = visits()
  const updated = topics.find(
    (t) =>
      t.lastReply &&
      (t.participated || me.value?.id === t.authorId) &&
      seen.some((v) => v.version === t.version && (!v.date || Date.parse(v.date) < Date.parse(t.lastReply))),
  )
  if (updated) return updated
  for (const { version } of seen) {
    const item = topics.find((t) => t.version === version)
    if (item) return item
  }
  return topics.find((t) => t.featured) || topics.find((t) => t.kind === 'prompt')
}
export const byReply = (a, b) => Date.parse(b.lastReply || b.date) - Date.parse(a.lastReply || a.date)
