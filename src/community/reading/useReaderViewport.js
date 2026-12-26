import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAssistantBack } from '../shell/runtime/usePageViewport'
import { useReaderPictures } from './useReaderPictures'

// Scrolling, image layout and a temporary look back at an earlier paragraph
// share one reading position. Only an explicit resume changes the latter.
export function useReaderViewport(row, end, complete, covered) {
  const route = useRoute()
  const router = useRouter()
  const peek = ref(route.query.peek === '1')
  const pages = useReaderPictures(row, end, complete, peek, covered)
  const selection = ref(null)
  const hideBar = ref(false)
  let lastScroll = 0
  useAssistantBack(covered)

  async function resume() {
    const query = { ...route.query }
    delete query.peek
    delete query.p
    delete query.picture
    if (await router.replace({ query })) return
    peek.value = false
    pages.savePosition(false, true)
  }

  function revisit(index) {
    const target = pages.positions.get(index)
    if (!target) return
    const rect = target.getBoundingClientRect()
    if (rect.top >= 60 && rect.bottom <= innerHeight) {
      target.focus({ preventScroll: true })
      return
    }
    if (peek.value && route.query.p === String(index)) return pages.returnTo(index)
    if (!peek.value) pages.savePosition()
    router.push({ query: { v: route.query.v, p: index, peek: '1' } })
  }

  function followScroll() {
    if (covered() || peek.value) return
    if (window.scrollY < 30) hideBar.value = false
    else if (Math.abs(window.scrollY - lastScroll) < 18) return
    else hideBar.value = window.scrollY > lastScroll
    lastScroll = Math.max(0, window.scrollY)
  }

  function toggleBar(event) {
    if (
      event.target.closest('button, a, input, [role="button"]') ||
      covered() ||
      !getSelection()?.isCollapsed
    )
      return
    hideBar.value = !hideBar.value
  }

  function readSelection() {
    const selected = window.getSelection()
    selection.value = null
    if (selected?.isCollapsed !== false || covered()) return
    const node = selected.getRangeAt(0).commonAncestorContainer
    const p = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest('p.prose')
    if (!p) return
    const index = Number(p.dataset.paragraph)
    if (pages.positions.get(index) === p) selection.value = { index, text: selected.toString() }
  }

  const listeners = new AbortController()
  const save = () => pages.savePosition(true)
  onMounted(() => {
    const { signal } = listeners
    document.addEventListener('selectionchange', readSelection, { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) save()
      },
      { signal },
    )
    window.addEventListener('pagehide', save, { signal })
    window.addEventListener('scroll', followScroll, { passive: true, signal })
  })
  onBeforeUnmount(() => {
    save()
    listeners.abort()
  })
  return { ...pages, peek, resume, revisit, selection, hideBar, toggleBar }
}
