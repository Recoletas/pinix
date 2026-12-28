import { computed, ref, shallowRef, nextTick, onMounted, watch } from 'vue'
import { library } from '../../services/writing/privateLibrary'
import { orderedBooks, recent, writingExcerpt } from '../../services/writing/manuscriptIndex'
import { useChapterArt } from './art/useChapterArt'

// The writing desk has one ordered list per book and a single notebook.
// Keep its place only for the current visit to the app, like the four main tabs.
const offsets = new Map()
const tiles = ref(true)
export function useWritingPosition(list, book, notes, tab, loaded) {
  watch(
    () => (!loaded.value ? undefined : tab.value === 'notes' ? null : book.value?.id),
    async (key, _, cleanup) => {
      if (key === undefined) return
      const first = key === null ? notes.value[0]?.key : book.value.last?.key
      let active = true
      cleanup(() => {
        active = false
        if (list.value) offsets.set(key, { first, top: list.value.scrollTop })
      })
      await nextTick()
      const saved = offsets.get(key)
      if (active && list.value) list.value.scrollTop = saved && saved.first === first ? saved.top : 0
    },
    { immediate: true },
  )
}

export function useWritingLibrary(route, panel) {
  const heads = shallowRef([]),
    problem = ref(''),
    loaded = ref(false),
    busy = ref(false)
  const notes = computed(() =>
    heads.value.filter((h) => h.kind === 'note').sort((a, b) => recent(b) - recent(a)),
  )
  const books = computed(() => orderedBooks(heads.value))
  const book = computed(() => books.value.find((b) => b.id === route.query.book) || books.value[0])
  const latest = computed(() => (route.query.tab === 'notes' ? null : book.value?.last))
  const latestRow = shallowRef()
  const stopped = computed(() => writingExcerpt(latestRow.value))
  watch(latest, async (item, _, cleanup) => {
    if (!item) return
    if (item.key !== latestRow.value?.key) latestRow.value = null
    let active = true
    cleanup(() => {
      active = false
    })
    try {
      const row = await library.read(item.key)
      if (active) latestRow.value = row
    } catch (e) {
      if (active) problem.value = e.message
    }
  })
  const picture = computed(() => (latest.value?.images.length ? latestRow.value : null))
  const { images: art, error: artError } = useChapterArt(picture)
  const bookTitles = computed(() => new Map(books.value.map((book) => [book.id, book.title])))
  async function run(action) {
    if (busy.value) return
    busy.value = true
    problem.value = ''
    try {
      await action()
    } catch (e) {
      if ('committed' in e) {
        panel.value = ''
        heads.value = await library.list()
      }
      problem.value = e.message
    } finally {
      busy.value = false
    }
  }
  function refresh() {
    return run(async () => {
      heads.value = await library.list()
      loaded.value = true
      await library.flush()
    })
  }
  onMounted(refresh)

  async function update(action) {
    await action()
    heads.value = await library.list()
  }
  function exportData(bookId) {
    panel.value = ''
    run(async () => {
      const service = await import('../../services/writing/privateArchive')
      if (bookId) await service.exportBook(bookId)
      else await service.exportLibrary()
    })
  }
  return {
    heads,
    tiles,
    books,
    book,
    notes,
    latest,
    stopped,
    art,
    artError,
    problem,
    busy,
    loaded,
    bookTitles,
    run,
    refresh,
    exportData,
    fileNote: (note, bookId) => update(() => library.fileNote(note, bookId)),
    remove: (item) => update(() => library.remove(item)),
    rename: (id, title) => update(() => library.rename(id, title)),
    append: (title) => library.append(book.value.id, title),
    createBook: (title) => library.createBook(title),
  }
}
