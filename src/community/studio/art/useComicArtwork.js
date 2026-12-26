import { computed, ref, shallowRef, onBeforeUnmount, onMounted } from 'vue'
import { pickedImage } from '../../shell/runtime/media'
import { notice } from '../../shell/runtime/navigation'
import { library } from '../../../services/writing/privateLibrary'
import { preparePhoto, photoReference } from '../../../services/writing/privatePictures'
import { openArchive } from '../../../services/writing/manuscriptWorld'
import { attachImage, bookPictures, comicItems, passageLink, cardLink } from '../../../services/writing/comicDrafts'

export function useComicArtwork(props, emit, editor, mode, change) {
  const { row, page, current, error, dirty, flush, start, open } = editor
  const loading = ref(true),
    heads = shallowRef([])
  const world = shallowRef(props.world),
    libraryArt = shallowRef([]),
    urls = ref({})
  const origin = computed(() => passageLink(props.chapter, props.range))
  const related = (head) =>
    head.links.find((l) =>
      props.photo
        ? l.hash === props.photo.hash
        : props.entry
          ? l.refType === 'worldbook-entry' && l.refId === props.entry.id
          : props.chapter && l.refType === 'chapter' && l.refId === props.chapter.id,
    )
  const made = computed(() => heads.value.slice().sort((a, b) => Number(!!related(b)) - Number(!!related(a))))
  const sourceCard = computed(() => props.entry && cardLink(props.entry, world.value.target.worldRevision))
  const index = computed(() => page.value?.panels.findIndex((p) => p.id === current.value.id))
  let alive = true
  function release() {
    alive = false
    for (const url of Object.values(urls.value)) URL.revokeObjectURL(url)
  }
  onBeforeUnmount(release)
  function artwork(photo, blob) {
    if (alive && !urls.value[photo.hash]) urls.value[photo.hash] = URL.createObjectURL(blob)
  }
  async function loadPhotos(list) {
    for (const p of list) {
      if (!alive) break
      if (!urls.value[p.hash]) artwork(p, await library.readPhoto(p))
    }
  }
  const selectedPhoto = (id) => row.value.photos.find((p) => p.id === id)
  const bound = computed(() => page.value.links.filter((l) => l.panelId === current.value.id))
  const versions = computed(() => current.value.imageTakeIds.map(selectedPhoto).filter(Boolean))
  const preview = computed(() =>
    page.value.panels.map((p) => ({
      ...p,
      url: urls.value[selectedPhoto(p.selectedTakeId)?.hash],
      crop: page.value.links.find((l) => l.panelId === p.id && l.refId === p.selectedTakeId)?.crop,
    })),
  )
  const focused = computed(() => preview.value[index.value])
  const reference = computed(() => bound.value.find((l) => l.refType === 'image' && l.reference))
  async function run(work) {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
      await work()
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  }
  async function refresh() {
    heads.value = await comicItems(props.bookId)
  }
  onMounted(async () => {
    try {
      world.value ||= await openArchive(props.bookId)
      await refresh()
      if (props.photo) await loadPhotos([props.photo])
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  })
  function create(reference = false, options) {
    run(async () => {
      const created = await start({
        card: sourceCard.value,
        passage: origin.value,
        photo: props.photo,
        reference,
        title: props.entry?.name || props.chapter?.value.title || world.value.title,
        ...options,
      })
      change('edit')
      if (created) emit('updated')
    })
  }
  function resume(head, panelId) {
    run(async () => {
      await open(head, panelId)
      change('edit')
      await loadPhotos(row.value.photos)
    })
  }
  function addPhoto(photo, blob, panelId = current.value.id) {
    attachImage(row.value, panelId, photo)
    dirty(photo, blob)
    if (mode.value === 'images') change('edit')
  }
  async function saveCandidate(panelId, { photo, blob }) {
    if (!alive || panelId !== current.value.id) return false
    const selected = current.value.selectedTakeId
    attachImage(row.value, panelId, photo)
    current.value.selectedTakeId = selected
    artwork(photo, blob)
    if (!(await dirty(photo, blob))) return false
    notice('已存入本格候选')
    return true
  }
  async function selectPhoto(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    await run(async () => {
      const panelId = current.value.id
      const blob = await pickedImage(file)
      const photo = await preparePhoto(blob)
      if (!alive) return
      artwork(photo, blob)
      addPhoto(photo, blob, panelId)
    })
  }
  function images() {
    run(async () => {
      libraryArt.value = await bookPictures(props.bookId)
      change('images')
      await loadPhotos(libraryArt.value)
    })
  }
  function put() {
    run(async () => {
      if (!(await flush())) return
      const photo = photoReference(selectedPhoto(current.value.selectedTakeId))
      if (
        !(await props.apply((list) => ({
          photos: list.some((p) => p.hash === photo.hash) ? list : [...list, photo],
        })))
      )
        throw Error('原稿已变动，请重新打开。')
      notice('已加入本章配图')
      emit('exit')
    })
  }
  async function deletePage() {
    await library.remove({ key: row.value.key, revision: page.value.revision })
    await refresh()
    emit('updated')
  }
  return {
    loading, index, urls, libraryArt, world, origin, sourceCard, made, related, bound, versions, preview, focused, reference,
    selectedPhoto, run, refresh, create, resume, addPhoto, saveCandidate, selectPhoto, images, put, deletePage,
  }
}
