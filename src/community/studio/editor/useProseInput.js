import { ref } from 'vue'
import { useManuscriptHistory } from './useManuscriptHistory'
import { usePreedit } from './usePreedit'

// The native input owns the provisional text. A history item, a toolbar edit
// and an IME commit go through the same confirmed-text notification.
export function useProseInput(input, changed, afterComposition) {
  const composing = ref(false)
  const preedit = usePreedit()
  const edits = useManuscriptHistory(input, position)
  const { text, canUndo, canRedo } = edits
  let composingAt, cursor, firstChange

  function position() {
    const el = input.value
    const { start, end } = el.caret || { start: el.selectionStart, end: el.selectionEnd }
    return { start, end, scroll: el.scrollTop }
  }
  function reset(value) {
    cursor = firstChange = undefined
    edits.reset(value)
    if (input.value) input.value.value = value
  }
  function historyCommand(direction) {
    if (composing.value || !edits.move(direction)) return
    cursor = firstChange = undefined
    changed(text.value, { history: true })
  }
  function historyKey(event) {
    if (event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    event.preventDefault()
    historyCommand(key === 'y' || event.shiftKey ? 'redo' : 'undo')
  }
  function historyAction(event) {
    if (event?.inputType === 'historyUndo') return 'undo'
    if (event?.inputType === 'historyRedo') return 'redo'
  }
  function beforeEdit(event) {
    if (composing.value || event.isComposing) return
    const command = historyAction(event)
    if (command) {
      if (event.cancelable) {
        event.preventDefault()
        historyCommand(command)
      }
      return
    }
    cursor = position()
    const { start, end } = cursor
    const replacement = event.cancelable && input.value.paragraphEdit?.(event)
    if (replacement) {
      event.preventDefault()
      replaceText(start, end, replacement)
      return
    }
    firstChange = event.inputType === 'deleteContentBackward' && start === end ? Math.max(0, start - 1) : start
  }
  function edit(event, before = cursor, offset = firstChange) {
    if (!input.value || composing.value || event?.isComposing) return
    cursor = firstChange = undefined
    const command = historyAction(event)
    if (command) {
      input.value.value = text.value
      historyCommand(command)
      return
    }
    input.value.normalizeParagraphs?.(event?.inputType)
    if (text.value === input.value.value) return
    edits.record(before || position())
    changed(text.value, { offset })
  }
  function replaceText(start, end, value, wrap = false) {
    const el = input.value
    if (!el || composing.value) return
    const before = position()
    el.setRangeText(value, start, end, 'end')
    if (wrap) el.setSelectionRange(start + 1, end + 1)
    el.revealCaret?.()
    edit(null, before, start)
  }
  function insertMark(mark) {
    const el = input.value
    if (document.activeElement !== el || composing.value) return
    const { selectionStart: start, selectionEnd: end } = el
    const pair = ['“”', '《》', '（）', '「」'].includes(mark)
    if (pair && start === end && el.value[end] === mark[1]) {
      el.setSelectionRange(end + 1, end + 1)
      return
    }
    replaceText(start, end, pair ? mark[0] + el.value.slice(start, end) + mark[1] : mark, pair)
  }
  function compositionStart(event) {
    preedit.begin(event)
    composingAt = position()
    composing.value = true
  }
  function compositionEnd(event) {
    if (!composing.value) return
    const el = input.value
    if (preedit.canceled(event)) {
      const { start, end, scroll } = composingAt
      if (el.value !== text.value) el.value = text.value
      el.setSelectionRange(start, end)
      el.scrollTop = scroll
    }
    composing.value = false
    edit(null, composingAt, composingAt.start)
    composingAt = undefined
    afterComposition?.()
  }
  return {
    text, canUndo, canRedo, composing, reset, historyKey, historyCommand, beforeEdit, edit, insertMark,
    replaceText, compositionStart, compositionEnd, position, committedPosition: () => composingAt ?? position(),
  }
}
