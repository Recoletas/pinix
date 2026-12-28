import { readingScope, storageName, temporary } from './scope'

// Opening a chapter counts as a visit even before the first scroll. Keep it
// out of progress, recommendation signals and the spoiler boundary.
const visitsKey = () => 'pinix.bookmark.' + readingScope() + ':visits'
export function visits() {
  if (temporary.value) return {}
  return JSON.parse(localStorage.getItem(visitsKey()) || '{}')
}
export function rememberVisit({ id, chapter, version }) {
  if (temporary.value) return
  const times = visits()
  times[id] = { chapter, version, time: Date.now() }
  localStorage.setItem(visitsKey(), JSON.stringify(times))
}

export function removeBookmarks(scope) {
  const prefixes = ['pinix.workpos:' + scope + ':', 'pinix.bookmark.' + scope + ':', 'pinix.topics:' + scope + ':']
  for (const key of Object.keys(localStorage)) {
    if (prefixes.some((p) => key.startsWith(p))) localStorage.removeItem(key)
  }
}
export function applyReadingReset(view) {
  const reset = view.preferences?.readingReset
  if (!reset || !view.self) return
  const scope = storageName('position') + ':' + view.self.id
  const key = 'pinix.cleared:' + scope
  if (localStorage.getItem(key) === String(reset)) return
  removeBookmarks(scope)
  localStorage.setItem(key, String(reset))
}
