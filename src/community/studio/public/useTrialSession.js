import { onBeforeUnmount, ref, watch } from 'vue'
import { trialQuota, trialText, writingModels } from '../assistant/trialText'
import { useWritingModels } from './useWritingModels'
import { me, preview, sessionScope } from '../../shell/runtime/scope'
import { refresh } from '../../shell/runtime/session'
import { ui } from '../../shell/runtime/navigation'

// Both editors share one request lifecycle. Each supplies its own revision
// checks and builds its own payload, including the origin of a derivative work.
export function useTrialSession({ matches, reset, personal = true, task } = {}) {
  const panelId = crypto.randomUUID()
  const models = useWritingModels(personal, task)
  const { quota } = models
  const partial = ref('')
  const sending = ref(false),
    preparing = ref(false)
  const secret = ref(''),
    error = ref('')
  let connection,
    request,
    disposed = false,
    loginRequested = false,
    guestChoice,
    owner = sessionScope()
  function stop() {
    request?.abort()
    partial.value = ''
    connection?.abort()
    sending.value = preparing.value = false
    loginRequested = false
    secret.value = ''
  }
  onBeforeUnmount(() => {
    disposed = true
    stop()
  })
  watch(
    () => models.selected.value?.id,
    () => {
      secret.value = ''
      if (sending.value) stop()
    },
    { flush: 'sync' }
  )
  function selectModel(item, slot) {
    if (sending.value) return
    if (item?.personal && preparing.value) stop()
    secret.value = ''
    try {
      models.select(item, slot)
      guestChoice = !me.value && item && !item.personal && !slot ? models.choice.value : undefined
      error.value = ''
      return true
    } catch (e) {
      error.value = e.message
    }
  }
  async function prepare(prompt = true, carry, force = false) {
    if (models.privateOnly.value) return
    if (!force && models.selected.value?.personal) return
    if (preparing.value || disposed || preview.value) return
    preparing.value = true
    error.value = ''
    connection = new AbortController()
    const { signal } = connection
    try {
      if (!me.value && (!ui.ready || ui.problem)) await refresh()
      if (signal.aborted) return
      if (!me.value) {
        if (ui.problem) throw Error(ui.problem)
        if (prompt) {
          loginRequested = true
          ui.authMode = 'login'
          ui.panel = 'account'
          return
        }
      }
      owner = sessionScope()
      const info = await (me.value ? trialQuota : writingModels)(signal)
      if (!signal.aborted && owner === sessionScope()) {
        models.load(info, carry)
      }
    } catch (e) {
      if (!signal.aborted) error.value = e.message
    } finally {
      if (!signal.aborted) preparing.value = false
    }
  }
  watch(sessionScope, (scope) => {
    if (owner === scope) return
    owner = scope
    if (me.value && loginRequested) {
      loginRequested = false
      void prepare(false, guestChoice)
      guestChoice = undefined
    } else {
      stop()
      guestChoice = undefined
      models.load(null)
      reset?.()
      void prepare(false)
    }
  })
  async function verify(sources, phase = 'adopt') {
    const current = await matches(sources, phase)
    if (disposed || !current || owner !== sessionScope()) throw Error('选段或账号已变动，请重新打开助手。')
  }
  async function exchange(input, sources, lookup) {
    if (sending.value || !quota.value || !models.selected.value) return
    const selected = models.selected.value
    error.value = ''
    sending.value = true
    request = new AbortController()
    const { signal } = request
    partial.value = ''
    const payload = {
      ...input,
      panelId,
      modelId: input.picture ? 'vision' : quota.value.id,
      model: input.picture ? quota.value.vision?.model : quota.value.model,
      key: input.picture ? undefined : secret.value || undefined,
    }
    secret.value = ''
    try {
      await verify(sources, 'send')
      if (signal.aborted) return
      const stream = (input.mode === 'ask' || input.mode === 'story') && !input.picture
      const append = (chunk) => {
        if (!signal.aborted && owner === sessionScope()) partial.value += chunk
      }
      const started = performance.now()
      const runTools =
        lookup &&
        (async (step) => {
          const { bookLookup } = await import('../../../services/writing/bookLookup')
          return bookLookup(lookup, signal, step)
        })
      async function serviceStep(history) {
        const result = await trialText(
          history ? { ...payload, lookup: history } : payload,
          signal,
          stream && !history ? append : undefined
        )
        if (!signal.aborted && owner === sessionScope()) models.debit(result, input.picture)
        return result
      }
      const result = selected?.personal
        ? await (
            await import('../../../services/writing/personalTurn')
          ).personalTurn(selected, owner, input, signal, append, runTools)
        : runTools
          ? await runTools(serviceStep)
          : await serviceStep()
      if (signal.aborted) return
      if (runTools) result.elapsedMs = Math.round(performance.now() - started)
      const cited = result.lookup?.passages
      await verify(
        cited?.length ? [...sources, ...cited.map((s) => ({ passage: s.match }))] : sources,
        'reply'
      )
      if (signal.aborted) return
      if (payload.mode === 'check' ? !Array.isArray(result.findings) : !result.text?.trim())
        throw Error('没有收到有效结果。')
      if (payload.mode === 'rewrite' && result.text === input.text)
        throw Error('模型返回了相同的文字。可以换一个具体要求再试。')
      return result
    } catch (e) {
      if (!signal.aborted) {
        error.value = e.name === 'TimeoutError' ? '模型响应超时，请重试。' : e.message
        if (!selected?.personal && [409, 429, 502].includes(e.status)) {
          const problem = error.value
          await prepare(false)
          if (!signal.aborted && !error.value) error.value = problem
        }
      }
    } finally {
      if (!signal.aborted) {
        partial.value = ''
        sending.value = false
      }
    }
  }

  return {
    partial,
    models,
    selectModel,
    quota,
    sending,
    preparing,
    secret,
    error,
    prepare,
    stop,
    exchange,
    verify,
  }
}
