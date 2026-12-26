import { computed, shallowRef } from 'vue'
import { useManualRefHistory } from '@vueuse/core'
import {
  MAX_WRITING_BLOCK_HISTORY_PER_CHAPTER,
  MAX_WRITING_BLOCK_HISTORY_STORAGE_CHARS,
} from '../../../../shared/writingBlockHistoryContract'

// WebView's document-wide undo also includes the assistant prompt and provisional
// IME updates. Commit only confirmed manuscript text, with both ends of the edit.
export function useManuscriptHistory(input, position) {
  const state = shallowRef({ content: '' })
  const { commit, clear, undo, redo, canUndo, canRedo, undoStack } = useManualRefHistory(state, {
    capacity: MAX_WRITING_BLOCK_HISTORY_PER_CHAPTER,
  })
  const text = computed(() => state.value.content)

  function reset(content) {
    state.value = { content }
    commit()
    clear()
  }
  function record(before) {
    state.value = { content: input.value.value, before, after: position() }
    commit()
    // Keep one undo even for a chapter larger than the usual text budget.
    let remaining = MAX_WRITING_BLOCK_HISTORY_STORAGE_CHARS
    for (const [i, entry] of undoStack.value.entries()) {
      remaining -= entry.snapshot.content.length
      if (i && remaining < 0) {
        undoStack.value.splice(i)
        break
      }
    }
  }
  function move(direction) {
    const back = direction === 'undo'
    if (!(back ? canUndo : canRedo).value) return false
    const prior = state.value
    if (back) undo()
    else redo()
    const cursor = back ? prior.before : state.value.after
    const el = input.value
    el.focus({ preventScroll: true })
    el.value = text.value
    el.setSelectionRange(cursor.start, cursor.end)
    el.scrollTop = cursor.scroll
    return true
  }
  return { text, reset, record, move, canUndo, canRedo }
}
