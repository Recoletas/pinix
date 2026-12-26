import { computed, ref, shallowRef, onMounted, watch } from 'vue'
import { library } from '../../services/writing/privateLibrary'
import { orderedBooks, recent, stoppingPoint } from '../../services/writing/manuscriptIndex'
import { useChapterArt } from './art/useChapterArt'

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
    cleanup(() => { active = false })
    try {
      const row = await library.read(item.key)
      if (active) latestRow.value = row
    } catch (e) {
      if (active) problem.value = e.message
    }
  })
  const picture = computed(() =>
    latest.value?.images.length ? latestRow.value : book.value?.rows.find((c) => c.images.length),
  )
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
    heads, books, book, notes, latest, stopped, art, artError, problem, busy, loaded, bookTitles,
    run, refresh, exportData,
    fileNote: (note, bookId) => update(() => library.fileNote(note, bookId)),
    remove: item => update(() => library.remove(item)),
    rename: (id, title) => update(() => library.rename(id, title)),
    append: (title) => library.append(book.value.id, title),
    createBook: (title) => library.createBook(title),
  }
}
