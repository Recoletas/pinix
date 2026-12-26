import { onBeforeUnmount, onMounted, watch } from 'vue'
import { recordReading } from '../../services/reading/deviceBooks'
import { markNames, showSource } from './readingMarks'
import { options } from '../shell/runtime/theme'

// A block can cover dozens of screens. Only count complete rows of glyphs
// inside the actual scrollport, even for indented text and variable fonts.
function boundary(el, edge, bottom) {
  const base = Number(el.dataset.offset)
  const node = el.firstChild
  if (!node) return base
  const range = new Range()
  let lo = 0,
    hi = node.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    range.setStart(node, mid)
    range.setEnd(node, mid + 1)
    const box = range.getBoundingClientRect()
    if (bottom ? box.bottom <= edge : box.top < edge) lo = mid + 1
    else hi = mid
  }
  return base + lo
}

export function visibleSpan(view) {
  const { top, bottom } = view.getBoundingClientRect()
  const rows = view.children
  let i = 0,
    j = rows.length - 1
  while (i <= j && rows[i].getBoundingClientRect().bottom <= top) i++
  while (j >= i && rows[j].getBoundingClientRect().top >= bottom) j--
  if (i > j) return
  const start = boundary(rows[i], top, false)
  const end = boundary(rows[j], bottom, true)
  if (start < end) return [start, end]
}

export function useReadingSpans(plane, info, paused, problem, advance) {
  let timer
  let previous, gesture
  let pending = Promise.resolve()
  function remember(start, end) {
    const book = info.value
    if (book.ranges?.some(([a, b]) => a <= start && end <= b)) return pending
    pending = pending.then(async () => {
      try {
        const changes = await recordReading(book, start, end)
        if (info.value?.version === book.version) info.value = { ...info.value, ...changes }
      } catch (e) {
        problem.value = '已读范围没有保存。' + e.message
      }
    })
    return pending
  }
  function cancel() {
    clearTimeout(timer)
    timer = null
  }
  function reset() {
    cancel()
    previous = null
  }
  function dwell(event) {
    cancel()
    gesture = !!event
    if (paused() || document.hidden) return
    const { clientWidth, clientHeight } = plane.value
    timer = setTimeout(() => {
      cancel()
      if (paused() || document.hidden) return
      if (plane.value.clientWidth !== clientWidth || plane.value.clientHeight !== clientHeight) return
      const span = visibleSpan(plane.value)
      if (span) {
        const prior = previous
        previous = span
        const fresh = gesture && !info.value.ranges?.some(([a, b]) => a <= span[0] && span[1] <= b)
        const saved = remember(...span)
        if (fresh && prior) void saved.then(() => {
          if (previous === span && !paused()) return advance(prior, span)
        })
        if (!options.pure) markNames(plane.value, span, info.value)
      }
    }, 1500)
  }
  // Keep a visit alive during kinetic scrolling. Only a user gesture can
  // advance an already authorized chapter.
  function settle() {
    CSS.highlights?.delete('pinix-name')
    if (timer) dwell(gesture)
  }
  watch(
    paused,
    (value) => {
      if (value) cancel()
    },
    { flush: 'sync' }
  )
  onMounted(() => {
    document.addEventListener('visibilitychange', reset)
  })
  onBeforeUnmount(() => {
    cancel()
    CSS.highlights?.delete('pinix-name')
    showSource(null)
    document.removeEventListener('visibilitychange', reset)
  })
  return { dwell, settle, remember, reset, flush: () => pending }
}
