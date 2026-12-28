import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { library, chapterKey } from '../../../services/writing/privateLibrary'
import {
  comicPosition,
  draftPage,
  writePage,
  panelPassage,
  passageLink,
} from '../../../services/writing/comicDrafts'
import { layoutOf } from '../../../services/writing/chapterPictures'

export function useComicPage(bookId) {
  const row = ref()
  const page = computed(() => row.value?.value)
  const current = computed(() => page.value?.panels.find((p) => p.id === row.value.cursor.panelId))
  const error = ref('')
  const writing = ref(false)
  const stale = shallowRef([])
  const moved = shallowRef([])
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
    moved.value = []
    row.value.value.revision = null
    error.value = ''
    return dirty()
  }
  async function open(head, panelId) {
    const item = await library.read(head.key)
    if (item.bookId !== bookId || item.kind !== 'comic') throw Error('此画页不在当前作品内。')
    const positions = await library.snapshot(async (tx) => {
      const issues = [],
        shifts = []
      for (const l of item.value.links.filter((l) => l.refType === 'chapter')) {
        const chapter = await tx.read(chapterKey(bookId, l.refId))
        const match = panelPassage(chapter, l)
        if (!match) issues.push(l.panelId)
        else if (l.start !== match.start) shifts.push(l.panelId)
      }
      return { issues, shifts }
    })
    stale.value = positions.issues
    moved.value = positions.shifts
    row.value = item
    error.value = ''
    select(comicPosition(item, panelId))
  }
  async function source(link, jump) {
    if (!(await flush())) return
    const chapter = await library.read(chapterKey(bookId, link.refId))
    const match = panelPassage(chapter, link)
    if (!match) {
      stale.value = [...stale.value, link.panelId]
      throw Error('原句有改动或有多处相同文字，请重新关联。')
    }
    if (jump) return jump({ chapter, match })
    const { ranges, selected } = layoutOf(chapter.value, { start: match.start, end: match.start })
    Object.assign(link, passageLink(chapter, { ...match, nodeId: ranges[selected]?.nodeId }))
    moved.value = moved.value.filter((id) => id !== link.panelId)
    await dirty()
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
  return {
    row,
    page,
    current,
    stale,
    moved,
    source,
    writing,
    pending,
    error,
    select,
    start,
    open,
    dirty,
    flush,
  }
}
