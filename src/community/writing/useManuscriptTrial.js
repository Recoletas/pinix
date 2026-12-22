import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { jumpToSource, openWorld } from '../../services/writing/manuscriptWorld'
import { checkSelection, selectedEvidence } from '../../services/writing/selectedEvidence'
import { trialHints, trialQuota, trialSelection, trialText } from '../trialText'
import { me, refresh, sessionScope, ui } from '../state'

export function useManuscriptTrial(props) {
  const { start, end } = props.selection
  const original = props.chapter.value.content
  const hasSelection = end > start
  const mode = ref(hasSelection ? 'rewrite' : 'continue')
  const evidence = shallowRef({ sources: [], issues: [] })
  const marked = ref([]),
    quota = shallowRef(null),
    candidate = shallowRef(null)
  const sending = ref(false),
    preparing = ref(false),
    applying = ref(false)
  const instruction = ref(''),
    secret = ref(''),
    error = ref(''),
    ready = ref(false),
    before = ref(!hasSelection),
    after = ref(false)
  const excerpt = shallowRef()
  let world,
    connection,
    request,
    applied = false,
    disposed = false,
    loginRequested = false,
    owner
  const hint = computed(() => trialHints[mode.value])
  const checking = computed(() => mode.value === 'check')
  const selected = computed(() => evidence.value.sources.filter((s, i) => marked.value.includes(i)))

  function choose(action) {
    if (sending.value || applying.value) return
    mode.value = action
    error.value = ''
    candidate.value = null
    instruction.value = ''
    marked.value = []
    secret.value = ''
    before.value = !hasSelection && action === 'continue'
    after.value = false
    try {
      const paragraph = world?.ctx.paragraphs.find((p) => p.node.attrs.nodeId === world.ctx.nodeId)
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
      world = await openWorld(props.chapter, props.selection)
      choose(mode.value)
      evidence.value = await selectedEvidence(world)
      ready.value = true
    } catch (e) {
      error.value = e.message
    }
  })
  function stop() {
    request?.abort()
    connection?.abort()
    sending.value = preparing.value = false
    loginRequested = false
    secret.value = ''
  }
  onBeforeUnmount(() => {
    disposed = true
    stop()
  })
  async function prepare() {
    if (preparing.value || disposed) return
    preparing.value = true
    error.value = ''
    connection = new AbortController()
    const { signal } = connection
    try {
      if (!me.value && !ui.ready) await refresh()
      if (signal.aborted) return
      if (!me.value) {
        if (ui.problem) throw Error(ui.problem)
        loginRequested = true
        ui.authMode = 'login'
        ui.panel = 'account'
        return
      }
      owner = sessionScope()
      const info = await trialQuota(signal)
      if (!signal.aborted) quota.value = info
    } catch (e) {
      if (!signal.aborted) error.value = e.message
    } finally {
      if (!signal.aborted) preparing.value = false
    }
  }
  watch(me, (user) => {
    if (user && loginRequested) {
      loginRequested = false
      void prepare()
    } else if (owner && owner !== sessionScope()) {
      stop()
      quota.value = candidate.value = null
      error.value = '登录状态有变，请重新确认。'
    }
  })
  async function verify(sources) {
    await checkSelection(world, sources)
    if (disposed || !props.matches() || owner !== sessionScope())
      throw Error('选段或账号已变动，请重新打开助手。')
  }
  async function generate() {
    if (sending.value || applying.value || !ready.value || !quota.value || !excerpt.value) return
    error.value = ''
    sending.value = true
    candidate.value = null
    request = new AbortController()
    const { signal } = request
    const sources = selected.value
    if (checking.value && !sources.length) {
      sending.value = false
      error.value = '请勾选要复核的依据。'
      return
    }
    const range = excerpt.value
    const payload = {
      kind: 'manuscript',
      mode: mode.value,
      instruction: instruction.value.trim() || hint.value,
      text: range.text,
      before: before.value ? range.before : '',
      after: after.value ? range.after : '',
      evidence: sources.map((s) => s.payload),
      key: secret.value || undefined,
    }
    secret.value = ''
    try {
      await verify(sources)
      if (signal.aborted) return
      const result = await trialText(payload, signal)
      if (signal.aborted) return
      quota.value = { ...quota.value, remaining: result.remaining, free: result.free }
      await verify(sources)
      if (signal.aborted) return
      if (checking.value ? !Array.isArray(result.findings) : !result.text?.trim())
        throw Error('没有收到有效结果。')
      if (payload.mode === 'rewrite' && result.text === range.text)
        throw Error('模型返回了相同的文字。可以换一个具体要求再试。')
      candidate.value = { ...result, mode: payload.mode, start: range.start, end: range.end, sources }
    } catch (e) {
      if (!signal.aborted) {
        error.value = e.name === 'TimeoutError' ? '模型响应超时，原文未改动。' : e.message
        if ([429, 502].includes(e.status)) quota.value = null
      }
    } finally {
      if (!signal.aborted) sending.value = false
    }
  }
  async function adopt() {
    const item = candidate.value
    if (!item?.text || item.mode === 'check' || applying.value || applied) return
    applying.value = true
    error.value = ''
    try {
      await verify(item.sources)
      if (candidate.value !== item) return
      props.apply(item)
      applied = true
    } catch (e) {
      candidate.value = null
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
    if (quota.value)
      return () => {
        quota.value = null
        secret.value = ''
        error.value = ''
      }
    return undefined
  })
  return {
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
