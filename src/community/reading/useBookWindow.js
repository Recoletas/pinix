import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { chapterAt, deviceShelf } from '../../services/reading/deviceBooks'

const elementAt = (node) => (node?.nodeType === 3 ? node.parentElement : node)?.closest?.('[data-offset]')
const nextPaint = () => new Promise((resolve) => requestAnimationFrame(resolve))

export function caretOffset(line, top) {
  if (!line?.textContent) return 0
  const bounds = line.getBoundingClientRect()
  if (bounds.top >= top) return 0
  const x = bounds.left + 1,
    y = top + 4
  const cursor = document.caretPositionFromPoint?.(x, y) || document.caretRangeFromPoint?.(x, y)
  const node = cursor?.offsetNode || cursor?.startContainer
  return node?.nodeType === 3 && node.parentElement === line ? (cursor.offset ?? cursor.startOffset) : 0
}

// Keep a short continuous scroll window, independent of chapter size. All
// visible positions, selections and jumps use offsets in the same plain text.
export function useBookWindow(book, text, problem) {
  const plane = ref()
  const pages = shallowRef([])
  const position = shallowRef()
  const loading = ref(false)
  const peeking = ref(false)
  const chapter = computed(() => chapterAt(text.value?.chapters || [], position.value?.offset || 0))
  let epoch = 0,
    scheduled = 0,
    saving,
    resizing,
    expanding = false,
    dirty = false
  let width = 0,
    pending = Promise.resolve()
  const rows = computed(() => pages.value.flatMap((page) => page.lines))

  function point(offset) {
    let i = rows.value.findIndex((row) => row.offset > offset)
    if (i < 0) i = rows.value.length
    const row = rows.value[i - 1]
    if (!row) return
    const line = row.line
    const n = offset - row.offset
    return {
      offset,
      chapter: chapterAt(text.value.chapters, offset)?.title || '',
      snippet: line.slice(n, n + 54),
      before: line.slice(Math.max(0, n - 16), n),
      after: line.slice(n + 54, n + 72),
    }
  }
  function topOffset() {
    const view = plane.value
    if (!view?.firstElementChild) return
    if (pages.value[0]?.i === 0 && view.scrollTop < 2) return 0
    const rect = view.getBoundingClientRect()
    const top = rect.top + 1
    const line = Array.from(view.querySelectorAll('[data-offset]')).find(
      (p) => p.getBoundingClientRect().bottom > top,
    )
    if (!line) return
    return Number(line.dataset.offset) + caretOffset(line, top)
  }
  function selection() {
    const selected = window.getSelection()
    if (!selected?.rangeCount || selected.isCollapsed) return
    const range = selected.getRangeAt(0)
    const from = elementAt(range.startContainer)
    if (!from || !plane.value?.contains(from) || !plane.value.contains(range.endContainer)) return
    const to = elementAt(range.endContainer)
    if (!to) return
    const raw = selected.toString()
    const quote = raw.trim()
    if (!quote) return
    return {
      offset: Number(from.dataset.offset) + (range.startContainer.nodeType === 3 ? range.startOffset :
        range.startOffset ? from.textContent.length : 0) + raw.length - raw.trimStart().length,
      end: Number(to.dataset.offset) + (range.endContainer.nodeType === 3 ? range.endOffset :
        range.endOffset ? to.textContent.length : 0) - (raw.length - raw.trimEnd().length),
      quote,
    }
  }

  function align(offset) {
    const view = plane.value
    const row = point(offset)
    if (!row || !view) return
    if (offset === 0) {
      view.scrollTop = 0
      return
    }
    // A paragraph can span dozens of screens. Locate the exact line using
    // a collapsed DOM range, rather than multiplying by a previous percentage.
    const el = Array.from(view.querySelectorAll('[data-offset]')).findLast(
      (p) => Number(p.dataset.offset) <= offset,
    )
    if (!el) return
    let y = el.getBoundingClientRect().top
    if (el.firstChild?.nodeType === 3 && el.textContent) {
      const range = new Range()
      const n = Math.min(el.textContent.length - 1, offset - Number(el.dataset.offset))
      range.setStart(el.firstChild, n)
      range.setEnd(el.firstChild, n + 1)
      const rect = range.getBoundingClientRect()
      if (rect.height)
        y = rect.top - Math.max(0, (parseFloat(getComputedStyle(el).lineHeight) - rect.height) / 2)
    }
    view.scrollTop += y - view.getBoundingClientRect().top - 1
  }
  async function load(i) {
    return { i, lines: await text.value.lines(i) }
  }
  function save() {
    clearTimeout(saving)
    if (!dirty || !book.value || !position.value) return pending
    dirty = false
    const { id, version } = book.value
    const change = { position: position.value, opened: Date.now() }
    pending = pending
      .then(() => deviceShelf.change(id, change, version))
      .catch((e) => {
        dirty = true
        problem.value = '阅读位置没有保存。' + e.message
      })
    return pending
  }
  function record(offset) {
    const anchor = point(offset)
    if (!anchor) return
    position.value = anchor
    if (peeking.value) return
    dirty = true
    clearTimeout(saving)
    saving = setTimeout(save, 260)
  }
  async function jump(target = 0, preview = false) {
    if (preview) await save()
    const request = ++epoch
    const offset = Math.max(0, Math.min(text.value.length - 1, target))
    const index = text.value.locate(offset)
    loading.value = true
    try {
      const candidates = [index - 1, index, index + 1].filter((i) => text.value.blocks[i])
      const next = await Promise.all(candidates.map(load))
      if (request !== epoch) return
      pages.value = next
      await nextTick()
      if (request !== epoch || !plane.value) return
      width = plane.value.clientWidth
      peeking.value = preview
      align(offset)
      record(offset)
      // A deliberate jump must survive closing the app straight from the
      // chapter list. Only continuous scrolling is debounced.
      await Promise.all([save(), nextPaint()])
    } catch (e) {
      if (request === epoch) problem.value = '无法读取本机书籍。' + e.message
    } finally {
      if (request === epoch) loading.value = false
    }
  }
  async function expand() {
    const view = plane.value,
      list = pages.value
    if (!view || !list.length || expanding || loading.value || selection()) return
    const down = view.scrollHeight - view.scrollTop < view.clientHeight * 2
    const up = view.scrollTop < view.clientHeight
    const next = down ? list.at(-1).i + 1 : up ? list[0].i - 1 : -1
    if (!text.value.blocks[next]) return
    const request = epoch
    expanding = true
    try {
      const page = await load(next)
      if (request !== epoch || selection()) return
      const reference = down ? list.at(-1) : list[0]
      const node = view.querySelector('[data-offset="' + reference.lines[0].offset + '"]')
      const y = node.getBoundingClientRect().top
      pages.value = down ? [...list.slice(-3), page] : [page, ...list.slice(0, 3)]
      await nextTick()
      if (request === epoch) view.scrollTop += node.getBoundingClientRect().top - y
    } catch (e) {
      if (request === epoch) problem.value = e.message
    } finally {
      expanding = false
    }
  }
  function scroll() {
    if (scheduled || loading.value || resizing || !plane.value) return
    scheduled = requestAnimationFrame(() => {
      scheduled = 0
      if (loading.value || resizing || !plane.value || plane.value.clientWidth !== width) return
      const offset = topOffset()
      if (offset !== undefined) record(offset)
      void expand()
    })
  }
  async function reflow() {
    const offset = position.value?.offset
    if (offset == null || loading.value) return
    const token = ++epoch
    resizing = token
    await nextTick()
    if (token === epoch) {
      width = plane.value.clientWidth
      align(offset)
    }
    await nextPaint()
    if (token === resizing) resizing = 0
  }
  let observer
  function hide() {
    if (document.hidden) void save()
  }
  onMounted(() => {
    observer = new ResizeObserver(() => {
      if (width && plane.value?.clientWidth !== width) void reflow()
    })
    observer.observe(plane.value)
    window.addEventListener('pinix:pause', save)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', save)
  })
  onBeforeRouteLeave(async () => { await save() })
  onBeforeUnmount(() => {
    epoch++
    observer?.disconnect()
    window.removeEventListener('pinix:pause', save)
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', save)
    cancelAnimationFrame(scheduled)
    void save()
  })
  return { plane, rows, chapter, position, loading, scroll, reflow, jump, save, selection, peeking }
}
