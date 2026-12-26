import { computed, nextTick, ref, shallowRef, watchEffect } from 'vue'
import { keepCaretVisible, selectionBand } from '../editor/selectionBand'

export function useManuscriptDock({
  input,
  entry,
  text,
  composing,
  conflict,
  loading,
  flush,
  selectSource,
  applyTrial,
}) {
  const dock = ref()
  const target = shallowRef()
  const open = ref(false)
  const moved = ref(false)
  const selected = ref(false)
  let serial = 0
  const changed = computed(() => {
    const original = target.value?.row
    return (
      !original ||
      original.key !== entry.value?.key ||
      conflict.value ||
      original.value.revision !== entry.value.value.revision ||
      text.value !== original.value.content
    )
  })

  watchEffect((cleanup) => {
    if (open.value && input.value) cleanup(keepCaretVisible(input.value))
  })
  let band
  watchEffect(
    (cleanup) => {
      if (!open.value || !input.value || composing.value || moved.value || changed.value) return
      const range = target.value.selection
      if (range.start === range.end || range.end - range.start > 3000) return
      band = selectionBand(input.value, range)
      cleanup(() => {
        band.remove()
        band = null
      })
    },
    { flush: 'post' },
  )
  function reveal() {
    nextTick(() => band?.reveal())
  }
  function samePosition() {
    const range = target.value?.selection
    const el = input.value
    return range && el && range.start === el.selectionStart && range.end === el.selectionEnd
  }
  // Track the caret without opening a new session or flushing on every keystroke.
  function track() {
    if (!target.value || !input.value) return
    selected.value = input.value.selectionEnd > input.value.selectionStart
    moved.value = !samePosition()
  }
  async function start(intent) {
    const el = input.value
    if (!el || loading.value || composing.value) return
    const previous = target.value
    loading.value = true
    try {
      if (!(await flush()) || input.value !== el || composing.value) return
      if (target.value !== previous || (intent && !intent.turnId && !open.value)) return
      const selection = { start: el.selectionStart, end: el.selectionEnd }
      target.value = { serial: ++serial, row: entry.value, selection, intent }
      track()
      open.value = true
    } finally {
      loading.value = false
    }
  }
  function showDock() {
    if (composing.value) return
    if (!dock.value?.hasWork) return start()
    track()
    open.value = true
  }
  function dismiss() {
    target.value = null
    open.value = false
  }
  function locate() {
    if (changed.value || composing.value) return
    selectSource(target.value.selection)
    track()
    reveal()
  }
  // Readers can finish a reply for the old sentence. Only its exact original
  // range is writable, including after a second, asynchronous source check.
  function matchesDock(phase) {
    if (!target.value || target.value.row.key !== entry.value?.key) return false
    if (phase === 'reply') return true
    return (
      !changed.value &&
      !composing.value &&
      samePosition() &&
      input.value.value === target.value.row.value.content
    )
  }
  async function apply(item) {
    if (!matchesDock()) throw Error('原文或选区已变动，请重新选取。')
    await applyTrial(item)
    dismiss()
  }
  return {
    dock,
    target,
    open,
    moved,
    selected,
    changed,
    track,
    start,
    showDock,
    dismiss,
    locate,
    reveal,
    matchesDock,
    apply,
  }
}
