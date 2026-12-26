import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { pictureIndex, placePicture } from '@pinax/core/contracts/communityPictures'
import { splitParagraphs } from '../../../../community/content.mjs'
import { api } from '../../shell/runtime/session'
import { notice } from '../../shell/runtime/navigation'
import { pickedImage } from '../../shell/runtime/media'

export function useDraftPictures(writing, panel, studio) {
  const { content: draft, current, chapter, input, ready, wrongAccount, record, saveForVisual } = writing
  const images = ref({}),
    uploading = ref(false)
  let active = true
  const picturePositions = computed(
    () => new Map(draft.value.chapters.map((c) => [c.id, splitParagraphs(c.body)])),
  )
  const stalePicture = computed(() =>
    draft.value.images.find(
      (m) =>
        (m.chapter && !picturePositions.value.has(m.chapter)) ||
        pictureIndex(picturePositions.value.get(m.chapter), m) === -1,
    ),
  )
  const insertion = ref(null)
  const attachment = ref(),
    spotlight = ref('')
  function openStudio(kind, pic) {
    if (kind !== 'results' && draft.value.mode === 'viewpoint' && !draft.value.characters[0]) {
      notice('先选择视角人物')
      panel.value = 'reference'
      return
    }
    attachment.value = pic
    panel.value = kind
  }
  async function addCandidate(job, chapterId, index) {
    const lines = picturePositions.value.get(chapterId)
    if (!lines || (draft.value.images.length >= 40 && !job.asset)) throw Error('请先核对插图章节和图片数量。')
    const page = await api('/visual/' + job.id + '/adopt', {})
    if (!active || wrongAccount.value || record.value !== job.draft) return
    if (!draft.value.images.some((m) => m.id === page.id)) {
      const pic = {
        ...page,
        placement: crypto.randomUUID(),
        links: [],
        at: '',
        caption: '',
        chapter: chapterId,
      }
      placePicture(pic, lines, index)
      draft.value.images.push(pic)
      if (draft.value.ai !== 'generated')
        draft.value.ai =
          draft.value.chapters.some((c) => c.body.trim()) || draft.value.images.length > 1
            ? 'assisted'
            : 'generated'
    }
    images.value[page.id] = (await api('/images/' + page.id + '?thumb=1')).data
    await saveForVisual()
    await studio.dismiss(job.id)
    if (active) {
      if (panel.value === 'results') {
        spotlight.value = page.id
        panel.value = 'media'
      }
      notice('已放入私人草稿')
    }
  }
  function openMedia() {
    spotlight.value = ''
    const body = chapter.value.body,
      offset = input.value?.selectionStart ?? 0
    const end = body.indexOf('\n', offset)
    const index = splitParagraphs(end === -1 ? body : body.slice(0, end)).length - 1
    insertion.value = index < 0 || ['illustration', 'comic'].includes(draft.value.kind) ? null : index
    panel.value = 'media'
  }

  async function media(event, target) {
    const files = [...event.target.files]
    event.target.value = ''
    if (!files.length || uploading.value) return
    if (target === 'images' && files.length + draft.value.images.length > 40) {
      notice('每份作品最多 40 张插图。')
      return
    }
    if (files.some((f) => f.size > 8 * 1024 * 1024)) {
      notice('每张图片请控制在 8 MB 以内。')
      return
    }
    const project = record.value
    const section = chapter.value.id
    const targetLines = picturePositions.value.get(section)
    const at = insertion.value,
      first = !current.value
    uploading.value = true
    try {
      for (const original of files) {
        const file = await pickedImage(original)
        const comic = target === 'images' && draft.value.kind === 'comic'
        const result = await api(comic ? '/images?comic=1' : '/images', file)
        if (!active || wrongAccount.value || project !== record.value) return
        const pages = result.pages || [result]
        if (target === 'images' && draft.value.images.length + pages.length > 40)
          throw Error('这张长图切页后超过 40 张，请拆分作品。')
        for (const page of pages) {
          const id = page.id
          if (target === 'images') {
            const pic = {
              ...page,
              placement: crypto.randomUUID(),
              links: [],
              at: '',
              caption: '',
              chapter: first && at == null ? '' : section,
            }
            placePicture(pic, targetLines, at)
            draft.value.images.push(pic)
          } else draft.value[target] = id
          images.value[id] =
            pages.length === 1 ? URL.createObjectURL(file) : (await api('/images/' + id + '?thumb=1')).data
        }
      }
    } catch (e) {
      notice(e.message)
    } finally {
      uploading.value = false
    }
  }
  watch(ready, async (value) => {
    if (!value) return
    const files = [...draft.value.images.map((m) => m.id), draft.value.map, draft.value.cover].filter(Boolean)
    for (const id of new Set(files)) {
      try {
        images.value[id] = (await api('/images/' + id + (id === draft.value.map ? '' : '?thumb=1'))).data
      } catch (e) {
        notice(e.message)
      }
    }
  })
  onBeforeUnmount(() => {
    active = false
    for (const src of Object.values(images.value)) if (src.startsWith('blob:')) URL.revokeObjectURL(src)
  })

  return {
    images,
    uploading,
    picturePositions,
    stalePicture,
    insertion,
    attachment,
    spotlight,
    openStudio,
    addCandidate,
    openMedia,
    media,
  }
}
