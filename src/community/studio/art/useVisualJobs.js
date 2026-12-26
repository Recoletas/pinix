import { computed, reactive, ref, shallowRef, onScopeDispose, watch } from 'vue'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { api } from '../../shell/runtime/session'
import { notice } from '../../shell/runtime/navigation'

// One job per request. The private draft owns it even when its sheet is closed.
export function useVisualJobs({ record, ready, wrongAccount, saveForVisual, scene = false }) {
  const tasks = shallowRef({ jobs: [] })
  const sending = ref(''),
    error = ref(''),
    requestId = ref('')
  const active = computed(() => (ready.value && !wrongAccount.value ? record.value : ''))
  const busy = computed(() => sending.value || tasks.value.jobs.find((j) => j.state === 'running')?.kind)
  const pending = computed(() => tasks.value.jobs.filter((j) => j.kind !== 'write' || j.state !== 'ready'))
  const variants = computed(() =>
    tasks.value.jobs
      .filter((j) => j.kind === 'write' && j.state === 'ready')
      .map(({ id, details, result, created_at }) => ({
        id,
        chapter: details.chapter,
        ...details.selection,
        original: details.original,
        anchor: details.anchor,
        value: result.text,
        created: Date.parse(created_at),
      })),
  )
  let version = 0
  async function refresh() {
    const id = active.value
    if (!id) return
    const token = ++version
    try {
      const result = await api((scene ? '/visual/scene/' : '/visual/') + id)
      if (token === version) {
        tasks.value = result
        error.value = ''
      }
    } catch (e) {
      if (token === version) error.value = e.message
    }
  }
  watch(
    active,
    () => {
      version++
      tasks.value = { jobs: [] }
      sending.value = ''
      requestId.value = ''
      error.value = ''
      void refresh()
    },
    { immediate: true },
  )
  function resume() {
    if (!document.hidden && (error.value || (busy.value && !sending.value))) void refresh()
  }
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', resume)
  let live = true
  onScopeDispose(() => {
    live = false
    version++
    window.removeEventListener('online', refresh)
    document.removeEventListener('visibilitychange', resume)
  })
  async function submit(input, text) {
    if (busy.value) throw Error('上一份任务还在进行。')
    const draft = active.value
    const id = crypto.randomUUID()
    sending.value = input.kind
    requestId.value = id
    try {
      const saved = await saveForVisual()
      if (!live || !draft || draft !== active.value || requestId.value !== id) return
      const request = { ...input, ...saved, id, hash: sha256HexOfText(text) }
      let result
      try {
        result = await api('/visual', request, AbortSignal.timeout(410000))
      } catch (e) {
        if (!live || active.value !== draft || requestId.value !== id) return
        await refresh()
        result = tasks.value.jobs.find((j) => j.id === id)
        if (!result) throw e.status ? e : Error('连接中断，请重连后先查看原任务。')
      }
      if (!live || active.value !== draft || requestId.value !== id || result.state === 'dismissed') return
      version++
      tasks.value = { ...tasks.value, jobs: [result, ...tasks.value.jobs.filter((j) => j.id !== id)] }
      void refresh()
      return result
    } finally {
      if (requestId.value === id) {
        requestId.value = ''
        sending.value = ''
      }
    }
  }
  async function dismiss(id) {
    try {
      await api('/visual/' + id + '/dismiss', {})
      if (requestId.value === id) {
        requestId.value = ''
        sending.value = ''
      }
      version++
      tasks.value = { ...tasks.value, jobs: tasks.value.jobs.filter((j) => j.id !== id) }
      if (scene && live) void refresh()
      return true
    } catch (e) {
      notice(e.message)
    }
  }
  return reactive({
    tasks,
    variants,
    pending,
    busy,
    requestId,
    error,
    submit,
    dismiss,
    refresh,
    saveForVisual,
  })
}
