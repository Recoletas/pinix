import { useKeyboard } from '../../shell/runtime/lifecycle'
import { useProseInput } from '../editor/useProseInput'
import { computed, ref, watch, nextTick } from 'vue'
import { draftTrialEdit, trialSelection } from '../assistant/trialText'
import { notice } from '../../shell/runtime/navigation'
import { blankChapter } from '../../../services/community/submission'

export function useSubmissionText(writing, studio, panel, actor, permitted) {
  const { content: draft, chapter, current, input, flush } = writing
  const selection = ref(null)
  const { focused, typing } = useKeyboard()
  const {
    reset, replaceText, composing, canUndo, canRedo, historyCommand, historyKey, beforeEdit,
    edit, compositionStart, compositionEnd, insertMark,
  } = useProseInput(input, (value) => { chapter.value.body = value })
  watch([input, chapter], ([el, section]) => {
    if (el && section) reset(section.body)
  }, { flush: 'sync' })
  const readings = computed(() =>
    [...studio.variants, ...draft.value.alternatives].sort((a, b) => b.created - a.created),
  )
  const imported = ref(null),
    selected = ref([])
  function startTrial() {
    if (!permitted.value.ai) {
      notice('该作品没有开放 AI 辅助')
      return
    }
    if (draft.value.mode === 'viewpoint' && !actor.value) {
      panel.value = 'reference'
      notice('先选择视角人物')
      return
    }
    const el = input.value,
      body = chapter.value.body
    try {
      selection.value = trialSelection(body, el.selectionStart, el.selectionEnd, chapter.value.id)
    } catch (e) {
      notice(e.message)
      return
    }
    panel.value = 'trial'
  }
  function remember(variation) {
    draft.value.alternatives.unshift(variation)
    void flush()
  }
  function dismiss(id) {
    if (studio.variants.some((v) => v.id === id)) return studio.dismiss(id)
    draft.value.alternatives = draft.value.alternatives.filter((a) => a.id !== id)
  }
  function adopt(variation) {
    const { id } = variation
    const index = draft.value.chapters.findIndex((c) => c.id === variation.chapter)
    const body = draft.value.chapters[index]?.body
    const change = permitted.value.ai && draftTrialEdit(body, variation)
    if (!change) {
      notice('原选段或授权有变化，请核对内容后重新试读。')
      return
    }
    current.value = index
    replaceText(0, body.length, change.body)
    const hasAuthorText = draft.value.chapters.some((c) => c !== chapter.value && c.body.trim()) || body.trim()
    if (draft.value.ai !== 'generated') draft.value.ai = hasAuthorText ? 'assisted' : 'generated'
    if (studio.variants.some((v) => v.id === id)) {
      void flush().then((ok) => {
        if (ok) void studio.dismiss(id)
      })
    } else dismiss(id)
    panel.value = ''
    nextTick(() => {
      input.value?.focus()
      input.value?.setSelectionRange(change.left, change.right)
    })
  }
  function addChapter() {
    draft.value.chapters.push(blankChapter())
    current.value = draft.value.chapters.length - 1
    panel.value = ''
  }
  async function parse(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    try {
      const { readCommunityCard } = await import('../../../../shared/readCommunityCard')
      imported.value = await readCommunityCard(file)
      selected.value = imported.value.objects.map((o) => o.id)
      panel.value = 'import'
    } catch (e) {
      notice(e.message)
    }
  }
  function merge() {
    const value = imported.value
    draft.value.objects.push(
      ...value.objects
        .filter((o) => selected.value.includes(o.id))
        .map((o) => ({ ...o, id: crypto.randomUUID(), related: [], reveals: [] })),
    )
    if (!draft.value.title) draft.value.title = value.title
    if (!chapter.value.body && value.opening) replaceText(0, 0, value.opening)
    if (value.author) draft.value.credit = [draft.value.credit, value.author].filter(Boolean).join('、')
    imported.value = null
    panel.value = 'archive'
  }
  return {
    focused, typing, composing, canUndo, canRedo, historyCommand, historyKey, beforeEdit, edit,
    compositionStart, compositionEnd, insertMark, readings, selection, startTrial, dismiss, adopt, remember,
    addChapter, parse, merge, imported, selected,
  }
}
