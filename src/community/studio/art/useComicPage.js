import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { library, chapterKey } from '../../../services/writing/privateLibrary'
import { comicPosition, draftPage, writePage, checkPassage } from '../../../services/writing/comicDrafts'

export function useComicPage(bookId) {
  const row = ref()
  const page = computed(() => row.value?.value)
  const current = computed(() => page.value?.panels.find((p) => p.id === row.value.cursor.panelId))
  const error = ref('')
  const writing = ref(false)
  const stale = shallowRef([])
  const pending = ref(false)
  let changed = 0,
    saved = 0,
    attempt
  const originals = new Map()
  async function persist() {
    writing.value = true
    try {
      while (saved < changed) {
        const batch = changed
        const input = JSON.parse(JSON.stringify(row.value))
        const result = await writePage(input, input.value.revision, new Map(originals))
        for (const { hash } of input.photos) originals.delete(hash)
        row.value.value.revision = result.value.revision
        saved = batch
      }
      pending.value = false
      error.value = ''
      return true
    } catch (e) {
      if (e.committed) row.value.value.revision = e.committed.value.revision
      error.value = e.message
      return false
    } finally {
      writing.value = false
      attempt = null
    }
  }
  function flush() {
    if (saved === changed) return true
    return (attempt ||= persist())
  }
  function dirty(photo, blob) {
    if (photo && blob) originals.set(photo.hash, blob)
    changed++
    pending.value = true
    return flush()
  }
  function select(panelId) {
    if (row.value.cursor.panelId === panelId) return
    row.value.cursor = { panelId }
    dirty()
  }
  function start(args) {
    row.value = draftPage(bookId, args)
    stale.value = []
    row.value.value.revision = null
    error.value = ''
    return dirty()
  }
  async function open(head, panelId) {
    const item = await library.read(head.key)
    if (item.bookId !== bookId || item.kind !== 'comic') throw Error('此画页不在当前作品内。')
    stale.value = await library.snapshot(async (tx) => {
      const issues = []
      for (const l of item.value.links.filter((l) => l.refType === 'chapter')) {
        const chapter = await tx.read(chapterKey(bookId, l.refId))
        if (!chapter?.value || !checkPassage(chapter, l)) issues.push(l.panelId)
      }
      return issues
    })
    row.value = item
    error.value = ''
    select(comicPosition(item, panelId))
  }
  function visibility() {
    if (document.hidden) void flush()
  }
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', flush)
  onBeforeUnmount(() => {
    void flush()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', flush)
  })
  return { row, page, current, stale, writing, pending, error, select, start, open, dirty, flush }
}
