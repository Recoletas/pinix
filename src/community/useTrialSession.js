import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { trialQuota, trialText } from './trialText'
import { me, preview, refresh, sessionScope, ui } from './state'

// Both editors share one request lifecycle. Each supplies its own revision
// checks and builds its own payload, including the origin of a derivative work.
export function useTrialSession({ matches, reset }) {
  const quota = shallowRef(null)
  const sending = ref(false),
    preparing = ref(false)
  const secret = ref(''),
    error = ref('')
  let connection,
    request,
    disposed = false,
    loginRequested = false,
    owner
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
  async function prepare(prompt = true) {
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
        if (!prompt) return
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
  watch(sessionScope, (scope) => {
    if (me.value && loginRequested) {
      loginRequested = false
      void prepare()
    } else if (owner && owner !== scope) {
      stop()
      quota.value = null
      reset()
      error.value = '登录状态有变，请重新确认。'
    }
  })
  async function verify(sources) {
    const current = await matches(sources)
    if (disposed || !current || owner !== sessionScope()) throw Error('选段或账号已变动，请重新打开助手。')
  }
  async function exchange(input, sources) {
    if (sending.value || !quota.value) return
    error.value = ''
    sending.value = true
    request = new AbortController()
    const { signal } = request
    const payload = {
      ...input,
      key: input.picture ? undefined : secret.value || undefined,
    }
    secret.value = ''
    try {
      await verify(sources)
      if (signal.aborted) return
      const result = await trialText(payload, signal)
      if (signal.aborted) return
      quota.value = input.picture
        ? { ...quota.value, vision: { ...quota.value.vision, remaining: result.remaining } }
        : { ...quota.value, remaining: result.remaining, free: result.free }
      await verify(sources)
      if (signal.aborted) return
      if (payload.mode === 'check' ? !Array.isArray(result.findings) : !result.text?.trim())
        throw Error('没有收到有效结果。')
      if (payload.mode === 'rewrite' && result.text === input.text)
        throw Error('模型返回了相同的文字。可以换一个具体要求再试。')
      return result
    } catch (e) {
      if (!signal.aborted) {
        error.value = e.name === 'TimeoutError' ? '模型响应超时，原文未改动。' : e.message
        if ([401, 409, 429, 502].includes(e.status)) quota.value = null
      }
    } finally {
      if (!signal.aborted) sending.value = false
    }
  }

  return { quota, sending, preparing, secret, error, prepare, stop, exchange, verify }
}
