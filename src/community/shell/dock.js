import { nextTick, shallowReactive, watch } from 'vue'
import { readingScope, temporary } from './runtime/scope'

export const tabs = [
  ['/', '阅读', 'book-open'],
  ['/worlds', '世界', 'compass'],
  ['/writing', '写作', 'pencil-line'],
  ['/shelf', '书架', 'books'],
]
const stops = shallowReactive(new Map())
const inDock = (path) => tabs.some(([p]) => p === path)
export const tabHref = (path, current) => (path === current ? path : stops.get(path)?.url || path)
let cancel

export function bindDock(router) {
  watch([readingScope, temporary], () => {
    stops.clear()
    cancel?.()
  })
  router.afterEach((to, from, failure) => {
    if (failure) return
    cancel?.()
    if (from.path === to.path || !inDock(from.path) || from.query.tool) return
    stops.set(from.path, { url: from.fullPath, top: window.scrollY })
  })
}

// The device shelf and private chapter list can finish loading after the route.
// Stop as soon as the old line is reachable, or the user takes over.
function waitForContent(top) {
  const events = new AbortController()
  const observer = new ResizeObserver(() => {
    window.scrollTo(0, top)
    if (window.scrollY >= top - 1) cancel()
  })
  cancel = () => {
    observer.disconnect()
    events.abort()
    cancel = null
  }
  for (const type of ['pointerdown', 'wheel', 'keydown'])
    window.addEventListener(type, cancel, { signal: events.signal, passive: true })
  observer.observe(document.querySelector('#app'))
}

export async function restoreScroll(to, from, saved) {
  // The reader restores the clicked story after the chapter is available.
  if (to.path.startsWith('/read/') && history.state?.offer) return false
  const channel = ['/', '/worlds', '/search'].includes(to.path) && to.query.tab !== from.query.tab
  if (!channel && to.path === from.path && to.query.v === from.query.v && !saved) return false
  await nextTick()
  if (to.hash === '#connection' || to.hash === '#taste') return { el: to.hash, top: 55 }
  const stop = from.path !== to.path && inDock(from.path) && stops.get(to.path)
  const target = saved || { top: stop?.url === to.fullPath ? stop.top : 0 }
  if (inDock(to.path) && target.top + innerHeight > document.documentElement.scrollHeight + 1)
    waitForContent(target.top)
  return target
}
