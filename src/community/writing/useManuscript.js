import { computed, nextTick, onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { countWritingText } from '../../../shared/writingTextMetrics'
import { library, blankNote, keyFor, chapterKey } from '../../services/writing/privateLibrary'
import { photoReference } from '../../services/writing/privatePictures'
import { downloadTextFile } from '../../utils/download'
import { notice } from '../state'
import { locationFor, lastWritingRoute } from './locations'
import { useManuscriptHistory } from './useManuscriptHistory'
import { usePreedit } from './usePreedit'

export function useManuscript() {
  const route = useRoute()
  const router = useRouter()
  const { noteId, bookId, chapterId } = route.params
  const isNote = Boolean(noteId)
  const key = isNote ? keyFor('note', noteId) : chapterKey(bookId, chapterId)
  const entry = shallowRef(null),
    input = ref(null),
    title = ref('')
  const edits = useManuscriptHistory(input, position)
  const { text, canUndo, canRedo } = edits
  const photos = shallowRef([]),
    error = ref(''),
    composing = ref(false)
  const dirty = ref(false),
    saving = ref(false),
    conflict = ref(false)
  const version = ref(0),
    committed = ref(0)
  const count = computed(() => countWritingText(text.value))
  const state = computed(() => {
    if (error.value) return '未保存'
    if (composing.value) return '输入中'
    if (saving.value || version.value !== committed.value) return '保存中'
    return entry.value?.seq ? '已保存' : '仅在本机'
  })

  let timer,
    lastAttempt = 0,
    active,
    disposed = false,
    restored = false
  const preedit = usePreedit()
  let origins, offset, restore, compositionCursor, editCursor
  const originals = new Map()
  // Match restored text to recently saved document identities and note origins.
  const history = new Map()
  function remember(row) {
    if (isNote) return
    const { content, editorDocument, noteOrigins = [] } = row.value
    history.delete(content)
    history.set(content, { editorDocument, noteOrigins })
    if (history.size > 20) history.delete(history.keys().next().value)
  }

  function position() {
    const el = input.value
    return { start: el.selectionStart, end: el.selectionEnd, scroll: el.scrollTop }
  }
  function matchesCursor(cursor, row) {
    return Object.keys(cursor).every((k) => cursor[k] === (row.cursor?.[k] || 0))
  }

  async function load() {
    try {
      const existing = await library.openEntry(key)
      const row = isNote && route.query.new && !existing ? blankNote(noteId) : existing
      if (!row?.value) throw Error('这份稿件已移除。请返回写作页查看本机作品。')
      if (disposed) return
      error.value = ''
      conflict.value = false
      entry.value = row
      history.clear()
      remember(row)
      photos.value = row.photos
      title.value = row.value.title
      edits.reset(row.value.content)
      await nextTick()
      if (!input.value) return
      // The WebView owns the active composition. Saves never replace its buffer.
      const el = input.value
      el.value = text.value
      if (route.query.new && !row.cursor) el.focus({ preventScroll: true })
      if (route.query.new && row.seq) localStorage.setItem(lastWritingRoute, route.path)
      const jump = window.history.state?.passage
      if (jump) window.history.replaceState({ ...window.history.state, passage: null }, '')
      const { start = 0, end = 0, scroll = 0 } = row.cursor || {}
      if (jump?.key === key && jump.revision === row.value.revision) selectSource(jump)
      else {
        el.setSelectionRange(start, end)
        el.scrollTop = scroll
      }
      restored = true
      if (scroll && !jump) {
        // WebView may scroll to the selection while its first CJK font finishes loading.
        document.fonts.ready.then(() => {
          if (
            !disposed &&
            !dirty.value &&
            input.value === el &&
            el.selectionStart === start &&
            el.selectionEnd === end
          )
            el.scrollTop = scroll
        })
      }
      await library.flush()
    } catch (e) {
      error.value = e.message
    }
  }

  function selectSource({ start, end }) {
    const el = input.value
    el.focus({ preventScroll: true })
    el.setSelectionRange(start, end)
  }

  function setScene(row) {
    entry.value = row
    photos.value = row.photos
    remember(row)
  }

  function queue(changed = true) {
    if (!restored || !entry.value || composing.value || disposed) return
    if (!changed && !dirty.value && !saving.value && matchesCursor(position(), entry.value)) return
    version.value++
    if (changed) dirty.value = true
    clearTimeout(timer)
    if (error.value) return
    if (!lastAttempt) lastAttempt = Date.now()
    const wait = Math.min(dirty.value ? 240 : 550, 1200 - (Date.now() - lastAttempt))
    timer = setTimeout(flush, wait)
  }

  function historyCommand(command) {
    if (composing.value || !edits.move(command)) return
    editCursor = undefined
    const saved = history.get(text.value)
    restore = saved?.editorDocument
    if (saved) origins = saved.noteOrigins
    queue()
  }
  function historyKey(event) {
    if (event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    event.preventDefault()
    historyCommand(key === 'y' || event.shiftKey ? 'redo' : 'undo')
  }
  function beforeEdit(event) {
    if (composing.value || event.isComposing) return
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
      if (event.cancelable) {
        event.preventDefault()
        historyCommand(event.inputType === 'historyUndo' ? 'undo' : 'redo')
      }
      return
    }
    editCursor = position()
    if (isNote || offset !== undefined) return
    const { start, end } = editCursor
    offset = event.inputType === 'deleteContentBackward' && start === end ? Math.max(0, start - 1) : start
  }
  function edit(event, before = editCursor) {
    if (!entry.value || !input.value || composing.value || event?.isComposing) return
    editCursor = undefined
    if (event?.inputType === 'historyUndo' || event?.inputType === 'historyRedo') {
      // A non-cancelable platform command may have already exposed a preedit.
      input.value.value = text.value
      historyCommand(event.inputType === 'historyUndo' ? 'undo' : 'redo')
      return
    }
    if (text.value === input.value.value) return
    edits.record(before || position())
    restore = undefined
    queue()
  }
  function replaceText(start, end, value, wrap = false) {
    const el = input.value
    const cursor = position()
    el.setRangeText(value, start, end, 'end')
    if (wrap) el.setSelectionRange(start + 1, end + 1)
    offset ??= start
    edit(null, cursor)
  }
  function compositionStart(event) {
    preedit.begin(event)
    compositionCursor = position()
    composing.value = true
  }
  function compositionEnd(event) {
    const el = input.value
    if (preedit.canceled(event)) {
      const { start, end, scroll } = compositionCursor
      if (el.value !== text.value) el.value = text.value
      el.setSelectionRange(start, end)
      el.scrollTop = scroll
    } else if (!isNote && el.value !== text.value) {
      offset ??= compositionCursor?.start
    }
    composing.value = false
    edit(null, compositionCursor)
    compositionCursor = undefined
    queue(false)
  }

  async function drain() {
    saving.value = true
    try {
      await library.flush()
      while (version.value !== committed.value) {
        const ticket = version.value
        const row = entry.value
        if (!row.seq && !photos.value.length && !text.value) {
          committed.value = ticket
          break
        }
        // text only contains committed input. Keep its cursor too if a new word is in flight.
        const cursor = compositionCursor ?? position()
        const unchanged =
          row.value.content === text.value &&
          (isNote || row.value.title === title.value) &&
          row.photos === photos.value &&
          !origins &&
          !restore
        if (unchanged && matchesCursor(cursor, row)) {
          committed.value = ticket
          continue
        }
        const snapshot = {
          content: text.value,
          title: title.value,
          photos: photos.value,
          offset,
          restore,
          cursor,
          originals: new Map(originals),
          origins,
        }
        offset = undefined
        let pending
        const saved = await library.save(row, snapshot).catch((e) => {
          if (!e.committed) throw e
          pending = e
          return e.committed
        })
        entry.value = saved
        remember(saved)
        if (restore === snapshot.restore) restore = undefined
        if (photos.value === snapshot.photos) photos.value = saved.photos
        // A navigation here would cancel a Back gesture that is waiting for this very save.
        if (isNote && !row.seq && route.query.new) localStorage.setItem(lastWritingRoute, route.path)
        if (origins === snapshot.origins) origins = undefined
        for (const hash of snapshot.originals.keys()) originals.delete(hash)
        committed.value = ticket
        if (pending) throw pending
      }
      dirty.value = version.value !== committed.value
      error.value = ''
      return !dirty.value
    } catch (e) {
      conflict.value = e.code === 'STALE_REVISION' || e.code === 'REMOVED'
      dirty.value = true
      error.value = e.name === 'QuotaExceededError' ? '存储空间不足，请导出文字或释放空间后重试。' : e.message
      return false
    } finally {
      saving.value = false
    }
  }
  async function flush() {
    clearTimeout(timer)
    lastAttempt = 0
    if (!entry.value || disposed) return true
    if (active) return active
    if (!error.value && version.value === committed.value) return true
    active = drain().finally(() => {
      active = null
    })
    return active
  }
  async function leave() {
    if (!restored || !entry.value) return true
    if (composing.value) {
      input.value?.blur()
      await nextTick()
      if (composing.value) return false
    }
    edit()
    if (entry.value && !error.value) queue(false)
    return flush()
  }
  function onVisibility() {
    if (document.hidden) void flush()
  }
  function beforeUnload(e) {
    if (!dirty.value && !composing.value) return
    void flush()
    e.preventDefault()
    e.returnValue = true
  }
  function rename(next) {
    title.value = next.trim()
    queue()
    return flush()
  }
  async function updatePhotos(change) {
    const prior = photos.value
    // Album changes can arrive while a caption is still saving. Compose edits
    // here, but show new files in the chapter only after storage commits.
    const { photos: list, blob } = change(prior)
    if (list === prior) return true
    if (blob) originals.set(list.at(-1).hash, blob)
    for (const hash of originals.keys()) if (!list.some((p) => p.hash === hash)) originals.delete(hash)
    photos.value = list
    queue()
    const saved = await flush()
    if (!saved && blob && originals.delete(list.at(-1).hash)) {
      const reason = error.value
      photos.value = prior
      if (!conflict.value) await flush()
      throw Error('参考图未添加。' + reason)
    }
    return saved
  }
  function insertNote(note) {
    const el = input.value
    el.focus({ preventScroll: true })
    const offset = el.selectionStart
    replaceText(offset, el.selectionEnd, note.value.content)
    origins = [
      ...(origins || entry.value.value.noteOrigins || []),
      { id: note.id, revision: note.value.revision, offset },
    ]
    queue()
  }
  async function copyText() {
    try {
      const result = await downloadTextFile(
        input.value?.value ?? text.value,
        (title.value || '速记') + '.txt',
      )
      if (!result.ok && !result.canceled) throw result.error
    } catch (e) {
      notice(e.message)
    }
  }
  async function keepCopy() {
    try {
      const saved = await library.save(blankNote(), {
        content: text.value,
        title: '',
        photos: photos.value.map(photoReference),
        originals,
        cursor: position(),
      })
      const removed = photos.value.length - saved.photos.length
      const message = removed ? '已另存为速记，' + removed + ' 张已移除的参考图未带入' : '已另存为速记'
      committed.value = version.value
      dirty.value = false
      originals.clear()
      origins = undefined
      restored = false
      if (!(await library.snapshot((tx) => tx.read(key)))?.value) {
        await router.replace(locationFor(saved))
        notice(message)
        return saved
      }
      await load()
      notice(removed ? message : '已另存为速记，原稿已重新读取')
      return saved
    } catch (e) {
      error.value = e.message
    }
  }
  onMounted(() => {
    void load()
    window.addEventListener('pinix:pause', flush)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', beforeUnload)
    document.addEventListener('visibilitychange', onVisibility)
  })
  onBeforeRouteLeave(leave)
  onBeforeRouteUpdate((to, from) => to.path === from.path || leave())
  onBeforeUnmount(() => {
    disposed = true
    clearTimeout(timer)
    window.removeEventListener('pinix:pause', flush)
    window.removeEventListener('pagehide', flush)
    window.removeEventListener('beforeunload', beforeUnload)
    document.removeEventListener('visibilitychange', onVisibility)
  })
  return {
    isNote,
    bookId,
    chapterId,
    entry,
    title,
    text,
    count,
    photos,
    error,
    composing,
    state,
    canUndo,
    canRedo,
    historyCommand,
    historyKey,
    replaceText,
    beforeEdit,
    input,
    saving,
    edit,
    compositionStart,
    compositionEnd,
    queue,
    updatePhotos,
    setScene,
    selectSource,
    rename,
    insertNote,
    flush,
    copyText,
    keepCopy,
    conflict,
  }
}
