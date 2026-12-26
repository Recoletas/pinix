import { computed, ref, shallowRef, nextTick, onMounted, watch } from 'vue'
import { library } from '../../services/writing/privateLibrary'
import { orderedBooks, recent, stoppingPoint } from '../../services/writing/manuscriptIndex'
import { useChapterArt } from './art/useChapterArt'

// The writing desk has one ordered list per book and a single notebook.
// Keep its place only for the current visit to the app, like the four main tabs.
const offsets = new Map()
export function useWritingPosition(list, book, tab, loaded) {
  watch(
    () => (!loaded.value ? undefined : tab.value === 'notes' ? null : book.value?.id),
    async (key, _, cleanup) => {
      let active = true
      cleanup(() => {
        active = false
        if (list.value) offsets.set(key, list.value.scrollTop)
      })
      await nextTick()
      const el = list.value
      if (!active || !el) return
      const current = el.querySelector('[aria-current="location"]')?.parentElement
      let top = offsets.get(key)
      if (top == null && current && current.offsetTop + current.offsetHeight > el.clientHeight) {
        const previous = current.previousElementSibling
        top = previous && el.clientHeight > 320 ? previous.offsetTop : current.offsetTop
      }
      el.scrollTop = top ?? 0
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
  const latest = computed(() => book.value?.last)
  const latestRow = shallowRef()
  const stopped = computed(() => stoppingPoint(latestRow.value))
  watch(latest, async (item, _, cleanup) => {
    latestRow.value = null
    if (!item) return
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
