import { ref, onBeforeUnmount, watch } from 'vue'
import { library, chapterKey } from '../../../services/writing/privateLibrary'
import { api } from '../../shell/runtime/session'
import { identity, manuscript } from '../../../../shared/publicManuscript'
import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { pictureIndex, placePicture } from '@pinax/core/contracts/communityPictures'
import { countWritingText } from '../../../../shared/writingTextMetrics'

export const imageKeys = (body) => [
  ...new Set([body.cover, body.map, ...body.images.map((i) => i.id)].filter(Boolean)),
]
const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']

export function useReleaseImages(book, form, error) {
  const choices = ref([]),
    urls = ref({}),
    counts = ref({})
  const local = new Map(),
    uploaded = new Map()
  let active = true,
    serial = 0
  function release(id) {
    if (urls.value[id]?.startsWith('blob:')) URL.revokeObjectURL(urls.value[id])
    delete urls.value[id]
    local.delete(id)
  }
  onBeforeUnmount(() => {
    active = false
    for (const id in urls.value) release(id)
  })
  watch(
    () => form.value?.chapters.filter((c) => c.selected).map((c) => c.source),
    async (selected) => {
      const ticket = ++serial
      if (!selected) return
      try {
        const rows = await library.snapshot((tx) =>
          Promise.all(selected.map((id) => tx.read(chapterKey(book.value.id, id)))),
        )
        if (!active || ticket !== serial) return
        const candidates = new Map()
        counts.value = Object.fromEntries(
          rows.map((r) => [r.id, countWritingText(manuscript(r.value, r.value.content))]),
        )
        for (const row of rows) {
          const lines = splitParagraphs(manuscript(row.value, row.value.content))
          for (const photo of row.photos) {
            const id = 'local-' + photo.hash
            if (!candidates.has(id)) candidates.set(id, { id, photo, placements: [] })
            for (const source of photo.placements || []) {
              const links = source.links.map((k) => identity(book.value, k))
              const pic = {
                id,
                placement: identity(book.value, source.placement),
                chapter: identity(book.value, row.id),
                caption: source.caption,
                links,
                at: '',
                reference: false,
                conceal: links.length > 0,
              }
              const after = pictureIndex(lines, source)
              if (after >= 0) placePicture(pic, lines, after)
              candidates.get(id).placements.push(pic)
            }
          }
        }
        if (book.value.mapPhoto) {
          const photo = book.value.mapPhoto
          const id = 'local-' + photo.hash
          if (!candidates.has(id)) candidates.set(id, { id, photo, placements: [], mapOnly: true })
        }
        for (const id of local.keys()) if (!candidates.has(id)) release(id)
        choices.value = [...candidates.values()]
        for (const [id, { photo }] of candidates) {
          if (urls.value[id]) continue
          const file = await library.readPhoto(photo)
          if (!active || ticket !== serial) return
          urls.value[id] = URL.createObjectURL(file)
          local.set(id, file)
        }
      } catch (e) {
        if (ticket === serial) error.value = e.message
      }
    },
    { immediate: true },
  )

  async function loadExisting(edition) {
    for (const id of imageKeys(edition)) {
      const thumb = await api('/images/' + id + '?thumb=1')
      if (!active) return
      urls.value[id] = thumb.data
    }
  }
  function checkAssets(body) {
    for (const id of imageKeys(body)) {
      if (body.ai === 'human' && choices.value.some((c) => c.id === id && c.photo.generated))
        throw Error('所选图片含 AI 试画，请在「署名与授权」中选择 AI 辅助或 AI 创作。')
      if (!urls.value[id]) throw Error('图片未就绪，或来自未选择的章节。请重新选择或移除。')
      const file = local.get(id)
      if (file && (!allowedTypes.includes(file.type) || file.size > 8 * 1024 * 1024))
        throw Error('公开配图支持 8 MB 以内的 PNG、JPEG 或 WebP。')
    }
    if ([body.cover, body.map].some((id) => id && body.images.some((i) => i.id === id)))
      throw Error('请单独选择封面和底图，避免提前展示正文插图。')
  }
  async function uploadImages(body, guard) {
    checkAssets(body)
    for (const id of imageKeys(body)) {
      if (!local.has(id)) continue
      guard()
      if (!uploaded.has(id)) uploaded.set(id, (await api('/images', local.get(id))).id)
      if (body.cover === id) body.cover = uploaded.get(id)
      if (body.map === id) body.map = uploaded.get(id)
      for (const pic of body.images) if (pic.id === id) pic.id = uploaded.get(id)
    }
  }
  return {
    choices,
    urls,
    loadExisting,
    checkAssets,
    uploadImages,
    counts,
    resetUploads: () => uploaded.clear(),
  }
}
