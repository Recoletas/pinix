import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { deviceShelf } from '../../services/reading/deviceBooks'
import { destination, crossedChapter, deltaVersion } from '../../services/reading/studyTarget'
import { useWritingModels, readingSession } from '../studio/public/useWritingModels'
import { activeIn } from '../../platform/network/personalProvider'
import { sessionScope } from '../shell/runtime/scope'

// Only the current reading session may exercise a grant. Receipts and evidence
// survive a restart. A different account, endpoint or API key cannot reuse it.
export function useReadingStudy(info, text) {
  const models = useWritingModels(true, 'world')
  const target = computed(() => destination(models.selected.value))
  const state = shallowRef()
  const warning = ref('')
  const busy = ref('')
  const reply = shallowRef()
  const consent = computed(() => {
    const auth = state.value?.auto
    if (
      auth?.version === deltaVersion &&
      auth.target === target.value &&
      auth.session === readingSession.value
    )
      return auth
    return null
  })
  let active, closed
  function stop() {
    active?.abort()
  }
  watch(
    readingSession,
    () => {
      if (busy.value === 'auto') stop()
    },
    { flush: 'sync' },
  )
  async function update(change) {
    const book = info.value
    const owner = sessionScope()
    const result = await deviceShelf.study(book, owner, change)
    if (
      !closed &&
      owner === sessionScope() &&
      info.value?.id === book.id &&
      info.value.version === book.version
    )
      state.value = result
    return result
  }
  watch(
    [sessionScope, () => info.value?.id, () => info.value?.version],
    () => {
      stop()
      state.value = reply.value = null
      warning.value = ''
      if (info.value)
        update().catch((e) => {
          warning.value = e.message
        })
    },
    { flush: 'sync' },
  )
  watch(
    [target, () => destination(models.current('reading'))],
    () => {
      stop()
      reply.value = null
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    closed = true
    stop()
  })

  async function authorize(chapters, tokens, roster = false) {
    if (!chapters) stop()
    warning.value = ''
    try {
      const selected = target.value
      if (chapters) readingSession.value ||= crypto.randomUUID()
      const session = readingSession.value
      await update((s) => {
        if (chapters && selected && selected === target.value && session === readingSession.value)
          s.auto = {
            id: crypto.randomUUID(),
            session,
            target: selected,
            chapters,
            tokens,
            roster,
            version: deltaVersion,
          }
        else delete s.auto
      })
    } catch (e) {
      warning.value = e.message
    }
  }

  // Normal reading needs the book's local switches only. Load the model
  // protocol and proof checks when the reader requests a study or a grant
  // actually crosses a chapter boundary.
  const study = () => import('../../services/reading/readingStudy')
  async function run(plan) {
    if (busy.value) return
    const item = models.current(plan.question ? 'reading' : 'world')
    const book = info.value,
      owner = sessionScope()
    const id = crypto.randomUUID()
    const controller = (active = new AbortController())
    const { signal } = controller
    busy.value = plan.automatic ? 'auto' : 'manual'
    warning.value = ''
    reply.value = null
    let result,
      service,
      reserved = false,
      sent = false
    try {
      if (plan.target !== destination(item) || owner !== plan.owner)
        throw Error('模型或账号已变更，请重新确认。')
      if (!navigator.onLine) throw Error('设备离线，本次没有发送。')
      service = await study()
      signal.throwIfAborted()
      await service.checkOriginals(text.value, plan, signal)
      const request = await service.studyRequest(owner, item, plan, signal)
      await deviceShelf.study(book, owner, (s, b) => {
        signal.throwIfAborted()
        service.reserve(s, b, plan, id)
      })
      reserved = true
      signal.throwIfAborted()
      if (!activeIn(owner, item.personal)) throw Error('连接已变更，请重新预览。')
      sent = true
      result = await request()
      signal.throwIfAborted()
      await service.checkOriginals(text.value, plan, signal)
      signal.throwIfAborted()
      if (!activeIn(owner, item.personal)) throw Error('连接已变更，本次结果未写入。')
      const saved = await deviceShelf.study(book, owner, (s, b) => {
        signal.throwIfAborted()
        service.checkPlan(s, b, plan)
        if (s.pending?.id !== id) throw Error('本次整理已停止。')
        service.settle(s, id, plan, result)
      })
      reserved = false
      if (closed || owner !== sessionScope() || signal.aborted) return
      state.value = saved
      if (!plan.automatic) reply.value = { ...result, end: plan.end, question: plan.question }
      if (plan.delta) {
        if (result.rejected)
          warning.value = result.rejected + ' 条未通过核对，可重新选择原文。'
        else if (!result.changes.length) warning.value = '已核对，没有新变化。'
      } else if (!result.items.length)
        warning.value = plan.question ? '没有找到可核对的原句。' : '没有核对到原句，未写入世界。'
      if (result.usage?.totalTokens == null) warning.value += ' 供应商未报告用量。'
      if (plan.delta && saved.world?.changes.some((c) => c.id.startsWith(id + '/'))) return id
    } catch (e) {
      if (!closed && owner === sessionScope()) warning.value = signal.aborted ? '已停止。' : e.message
      try {
        if (reserved || plan.automatic) {
          const saved = await deviceShelf.study(book, owner, (s) => {
            if (s.pending?.id === id) {
              if (sent) service.settle(s, id, plan, { usage: result?.usage || e.usage, reported: result?.reported })
              else delete s.pending
            }
            if (s.auto && s.auto.id === plan.automatic) delete s.auto
          })
          if (!closed && owner === sessionScope()) state.value = saved
        }
      } catch (problem) {
        if (!closed && owner === sessionScope()) warning.value += problem.message
      }
    } finally {
      busy.value = ''
      active = null
    }
  }
  async function advance(previous, span) {
    const auth = consent.value
    if (!auth || busy.value || closed) return
    const range = crossedChapter(text.value, previous, span)
    if (!range) return
    try {
      const book = info.value,
        owner = sessionScope()
      const { studyPlan } = await study()
      if (closed || auth.id !== consent.value?.id || owner !== sessionScope() || book.id !== info.value?.id || book.version !== info.value.version) return
      const plan = await studyPlan(book, text.value, state.value, models.selected.value, range[1], {
        automatic: auth.id,
      })
      if (!closed && plan && auth.id === consent.value?.id && !document.hidden) await run({ ...plan, owner })
    } catch (e) {
      warning.value = e.message
    }
  }
  return { state, busy, warning, reply, consent, stop, authorize, run, advance, update }
}
