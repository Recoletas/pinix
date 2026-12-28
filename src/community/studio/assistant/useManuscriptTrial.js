import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { readExcerpt } from '../../../services/writing/discussion'
import { validateAssistantChanges } from '@pinax/core/assistantEditProposal'
import { jumpToSource } from '../../../services/writing/manuscriptWorld'
import { assistantContext, checkSelection, selectedEvidence } from '../../../services/writing/selectedEvidence'
import { trialHints, trialSelection, trialRevision } from './trialText'
import { preview, sessionScope } from '../../shell/runtime/scope'
import { useTrialSession } from '../public/useTrialSession'

// Grant lasts for this page and destination. No authorization in the backup.
const grant = ref('')
watch(
  sessionScope,
  () => {
    grant.value = ''
  },
  { flush: 'sync' },
)

export function useManuscriptTrial(props) {
  const { start, end } = props.selection
  const original = props.chapter.value.content
  const hasSelection = end > start
  const mode = ref('ask')
  const evidence = shallowRef({ sources: [], issues: [] })
  const marked = ref([]),
    candidate = ref(null)
  const applying = ref(false)
  const instruction = ref(''),
    ready = ref(false),
    before = ref(!hasSelection),
    after = ref(false)
  const excerpt = shallowRef()
  let world,
    applied = false
  const session = useTrialSession({
    task: () => (mode.value === 'ask' ? 'chat' : 'writing'),
    async matches(sources, phase) {
      await checkSelection(world, sources, { priorText: props.inline && phase === 'reply' })
      return props.matches(phase)
    },
    reset() {
      candidate.value = null
      instruction.value = ''
    },
  })
  const { quota, sending, preparing, secret, error, prepare, stop, verify } = session
  const status = ref('')
  const destination = computed(() => {
    const m = session.models.selected.value
    if (!m) return ''
    return JSON.stringify([m.id, m.model, m.personal?.baseUrl || m.provider, m.personal?.api])
  })
  const scope = computed(() =>
    ready.value &&
    world.ctx &&
    !world.visualSource &&
    destination.value &&
    (quota.value?.personal || quota.value?.tools)
      ? JSON.stringify([sessionScope(), props.chapter.bookId, destination.value])
      : '',
  )
  const lookup = computed({
    get: () => !!scope.value && grant.value === scope.value,
    set: (value) => {
      grant.value = value ? scope.value : ''
      if (!value && sending.value) stop()
    },
  })
  watch(destination, (next, last) => {
    if (last && last !== next) grant.value = ''
  })
  async function visit(hit, turnId) {
    try {
      const source = await readExcerpt(props.chapter.bookId, hit)
      await props.jump({ ...source, fromAssistant: true, turnId })
    } catch (e) {
      error.value = e.message
      throw e
    }
  }
  const hint = computed(() => trialHints[mode.value])
  const checking = computed(() => mode.value === 'check')
  const selected = computed(() => evidence.value.sources.filter((s, i) => marked.value.includes(i)))

  function choose(action) {
    if (sending.value || applying.value || mode.value === action) return
    mode.value = action
    error.value = ''
    candidate.value = null
    instruction.value = ''
    marked.value = []
    secret.value = ''
    before.value = !hasSelection && action === 'continue' && start > 0
    after.value = false
    if (action === 'ask') return
    try {
      const paragraph = world.ctx?.paragraphs.find((p) => p.node.attrs.nodeId === world.ctx.nodeId)
      excerpt.value =
        checking.value && !hasSelection && paragraph
          ? trialSelection(original, paragraph.start, paragraph.start + paragraph.source.length)
          : trialSelection(original, start, end, props.chapter.id)
    } catch (e) {
      excerpt.value = null
      error.value = e.message
    }
  }
  onMounted(async () => {
    try {
      world = await assistantContext(props.chapter, props.selection)
      if (world.ctx) evidence.value = await selectedEvidence(world)
      ready.value = true
      if (!preview.value && navigator.onLine) void prepare(false)
    } catch (e) {
      error.value = e.message
    }
  })
  function exchange(input, sources, sent) {
    if (applying.value || !ready.value) return
    candidate.value = null
    status.value = ''
    const book = scope.value
    const tools =
      mode.value === 'ask' && lookup.value && !input.picture
        ? {
            chapter: props.chapter,
            sent,
            world,
            changed: () => !lookup.value || scope.value !== book,
            event: (text) => {
              status.value = text
            },
          }
        : undefined
    return session.exchange(
      {
        ...(mode.value === 'ask' && world.visualSource
          ? { kind: 'draft', source: world.visualSource }
          : { kind: 'manuscript' }),
        mode: mode.value,
        ...input,
        evidence: sources.filter((s) => s.payload).map((s) => s.payload),
      },
      sources,
      tools,
    )
  }
  function validateDraft(text) {
    if (props.chapter.kind !== 'chapter' || checking.value) return
    const range = excerpt.value
    const rewrite = mode.value === 'rewrite'
    const change = {
      kind: 'chapter',
      targetId: props.chapter.id,
      field: 'content',
      operation: rewrite ? 'replace' : range.after ? 'insert' : 'append',
      before: rewrite ? range.text : range.after,
      after: text,
      reason: instruction.value.trim() || hint.value,
    }
    validateAssistantChanges({ changes: [change] })
  }
  async function generate(previous) {
    const range = excerpt.value
    const sources = selected.value
    if (!range || mode.value === 'ask') return
    if (checking.value && !sources.length) {
      error.value = '请勾选要复核的依据。'
      return
    }
    const result = await exchange(
      {
        ...(previous?.answer
          ? { direction: { question: previous.question, answer: previous.answer.slice(0, 1500) } }
          : {}),
        instruction: instruction.value.trim() || hint.value,
        text: range.text,
        before: before.value ? range.before : '',
        after: after.value ? range.after : '',
      },
      sources,
    )
    if (!result) return
    try {
      validateDraft(result.text)
      candidate.value = { ...result, mode: mode.value, start: range.start, end: range.end, sources }
    } catch (e) {
      error.value = e.message
    }
  }
  async function adopt(selectedText) {
    const item = candidate.value
    if (!item?.text || item.mode === 'check' || applying.value || applied) return
    const text = item.mode === 'rewrite' && typeof selectedText === 'string' ? selectedText : item.text
    if (!text.trim()) return
    applying.value = true
    error.value = ''
    try {
      await verify(item.sources)
      if (candidate.value !== item) return
      if (
        item.mode === 'rewrite' &&
        !trialRevision(props.chapter.value.content, {
          original: excerpt.value.text,
          anchor: excerpt.value.anchor,
          start: item.start,
          end: item.end,
        })
      )
        throw Error('原句已变化，请用新选段重新核对。')
      if (text !== item.text) validateDraft(text)
      await props.apply({ ...item, text })
      applied = true
    } catch (e) {
      error.value = e.message
    } finally {
      applying.value = false
    }
  }
  async function reveal(source) {
    try {
      await props.jump(await jumpToSource(world.target, source.passage.anchor))
    } catch (e) {
      error.value = e.message
    }
  }
  const back = computed(() => {
    if (sending.value || preparing.value) return stop
    if (candidate.value)
      return () => {
        if (!applying.value) candidate.value = null
      }
    if (mode.value !== 'ask') return () => choose('ask')
    return undefined
  })
  return {
    status,
    scope,
    lookup,
    visit,
    destination,
    partial: session.partial,
    models: session.models,
    selectModel: session.selectModel,
    exchange,
    verify,
    reveal,
    hasSelection,
    ready,
    mode,
    checking,
    excerpt,
    evidence,
    marked,
    quota,
    candidate,
    hint,
    before,
    after,
    sending,
    preparing,
    applying,
    instruction,
    secret,
    error,
    choose,
    prepare,
    stop,
    generate,
    adopt,
    back,
  }
}
