import { ref, shallowRef, watch } from 'vue'
import { library } from '../../../services/writing/privateLibrary'

// The library has a directory record, the editor already holds the chapter.
// A cursor save must not decode the same photo again.
export function useChapterArt(chapter, limit = 1) {
  const images = shallowRef([])
  const error = ref('')
  watch(
    () => {
      const row = chapter.value
      const hashes = row?.images || row?.photos?.map((p) => p.hash)
      return hashes?.length ? row.key + ':' + hashes.slice(0, limit).join(',') : ''
    },
    async (key, _, cleanup) => {
      images.value = []
      error.value = ''
      if (!key) return
      let current = true
      const urls = []
      cleanup(() => {
        current = false
        for (const url of urls) URL.revokeObjectURL(url)
      })
      try {
        const row = chapter.value.photos ? chapter.value : await library.read(chapter.value.key)
        for (const photo of row.photos.slice(0, limit)) {
          if (!current) return
          const blob = await library.readPhoto(photo)
          if (!current) return
          urls.push(URL.createObjectURL(blob))
          images.value = [...urls]
        }
      } catch (e) {
        if (current) error.value = e.message
      }
    },
    { immediate: true },
  )
  return { images, error }
}
