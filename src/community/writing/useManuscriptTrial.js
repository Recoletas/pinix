import { computed, onMounted, ref, shallowRef } from 'vue'
import { jumpToSource } from '../../services/writing/manuscriptWorld'
import { assistantContext, checkSelection, selectedEvidence } from '../../services/writing/selectedEvidence'
import { trialHints, trialSelection } from '../trialText'
import { preview } from '../state'
import { useTrialSession } from '../useTrialSession'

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
          : trialSelection(original, start, end)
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
  function exchange(input, sources) {
    if (applying.value || !ready.value) return
    candidate.value = null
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
    )
  }
  async function generate() {
    const range = excerpt.value
    const sources = selected.value
    if (!range || mode.value === 'ask') return
    if (checking.value && !sources.length) {
      error.value = '请勾选要复核的依据。'
      return
    }
    const result = await exchange(
      {
        instruction: instruction.value.trim() || hint.value,
        text: range.text,
        before: before.value ? range.before : '',
        after: after.value ? range.after : '',
      },
      sources,
    )
    if (result) candidate.value = { ...result, mode: mode.value, start: range.start, end: range.end, sources }
  }
  async function adopt() {
    const item = candidate.value
    if (!item?.text || item.mode === 'check' || applying.value || applied) return
    applying.value = true
    error.value = ''
    try {
      await verify(item.sources)
      if (candidate.value !== item) return
      await props.apply(item)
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
