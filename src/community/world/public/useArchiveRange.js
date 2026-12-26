import { computed, ref, shallowRef, watch } from 'vue'
import { data, readingScope, temporary } from '../../shell/runtime/scope'
import { readArchive } from '../../shell/runtime/reading'

// The directory and the opened book use the same edition and chapter cut-off.
// Only books for which the reader set a limit require a separate projection.
export function useArchiveRange(book) {
  const key = computed(
    () => book.value && 'pinix.range:' + readingScope() + ':' + temporary.value + ':' + book.value.id,
  )
  const limit = shallowRef()
  watch(
    key,
    (k) => {
      limit.value = k && JSON.parse(sessionStorage.getItem(k))
    },
    { immediate: true },
  )
  const read = computed(() => book.value?.chapters.filter((c) => c.read) || [])
  const current = computed(() =>
    limit.value && limit.value.version === book.value?.version
      ? read.value.find((c) => c.id === limit.value.through)
      : undefined,
  )
  const full = computed(() => data.value.worlds[book.value?.id])
  const partial = shallowRef()
  const error = ref('')
  const retry = ref(0)
  const archive = computed(() => (current.value ? partial.value : full.value))
  watch(
    [key, current, full, retry],
    async (_, __, clean) => {
      partial.value = undefined
      error.value = ''
      if (!current.value) return
      const controller = new AbortController()
      clean(() => controller.abort())
      try {
        const result = await readArchive(book.value, current.value.id, controller.signal)
        if (!controller.signal.aborted) partial.value = result
      } catch (e) {
        if (!controller.signal.aborted) error.value = e.message
      }
    },
    { immediate: true },
  )
  function setRange(through) {
    limit.value = through ? { through, version: book.value.version } : null
    if (through) sessionStorage.setItem(key.value, JSON.stringify(limit.value))
    else sessionStorage.removeItem(key.value)
  }
  return { read, current, archive, error, retry, setRange }
}
