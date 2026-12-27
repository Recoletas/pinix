import { computed, reactive, ref, shallowRef, watch, onScopeDispose } from 'vue'
import { showConfirmDialog } from 'vant'
import { library } from '../../../services/writing/privateLibrary'
import { followUp } from '../../../services/writing/discussion'
import { answerSources, answerView, sourcesCurrent } from '../../../services/writing/answerSources'
import { sketchPassage } from '../../../services/writing/sceneSketch'
import { me, sessionScope } from '../../shell/runtime/scope'

// Unsent questions stay in memory, scoped to the active account and manuscript.
// Never restore attachments, model credentials or a previous source selection.
const pendingQuestions = new Map()
// Crossing chapters remounts the editor. Keep one return ticket in this tab,
// never put passages in history.state, the discussion store or the next prompt.
let returning
watch(sessionScope, () => { returning = null }, { flush: 'sync' })

export function useDiscussion(props) {
  const { chapter, selection, session } = props
  const passage = chapter ? sketchPassage(chapter, selection) : selection
  let { text: here, before, after } = passage
  if (!chapter && !here) {
    const left = before.lastIndexOf('\n') + 1
    const right = after.split('\n')[0].length
    here = before.slice(left) + after.slice(0, right)
    before = before.slice(0, left)
    after = after.slice(right)
  }
  const nearby = [
    {
      side: 'before',
      label: '上文',
      text: before
        .slice(-600)
        .replace(/^[\uDC00-\uDFFF]/u, '')
        .trim(),
    },
    {
      side: 'after',
      label: '下文',
      text: after
        .slice(0, 600)
        .replace(/[\uD800-\uDBFF]$/u, '')
        .trim(),
    },
  ].filter((item) => item.text)
  const attached = ref([])
  const include = ref(Boolean(here.trim()) && here.length <= 3000)
  const question = ref('')
  const frame = ref('')
  watch(frame, (value) => { session.models.picture = !!value }, { flush: 'sync' })
  onScopeDispose(() => { session.models.picture = false })
  const picked = ref([])
  const quote = shallowRef()
  const carry = ref(!props.inline)
  const reply = shallowRef()
  const messages = shallowRef([])
  const lookups = shallowRef(new Map())
  const pending = ref('')
  const processing = ref(false)
  const saving = ref(false)
  const issue = ref('')
  const loading = ref(false)
  const target = props.standalone ? 'writing' : chapter?.seq ? chapter.key : null
  const account = computed(() => (me.value || session.models.selected?.personal ? sessionScope() : ''))
  if (props.inline && chapter) {
    let key = JSON.stringify([sessionScope(), chapter.key])
    question.value = pendingQuestions.get(key) || ''
    watch(
      sessionScope,
      (owner, previous) => {
        // The first quota refresh can identify the writer after they start typing.
        const keep =
          previous.endsWith(':guest') && previous.slice(0, -5) === owner.slice(0, owner.lastIndexOf(':') + 1)
        if (keep) pendingQuestions.delete(key)
        key = JSON.stringify([owner, chapter.key])
        if (keep && question.value) pendingQuestions.set(key, question.value)
        else question.value = pendingQuestions.get(key) || ''
      },
      { flush: 'sync' },
    )
    watch(
      question,
      (value) => {
        if (value) pendingQuestions.set(key, value)
        else pendingQuestions.delete(key)
      },
      { flush: 'sync' },
    )
  }
  const quota = computed(() => (frame.value ? session.quota?.vision : session.quota))
  // A search needs a turn to request a tool and another to read the result.
  const searching = computed(() => session.lookup && !frame.value)
  const short = computed(() => searching.value && quota.value?.remaining === 1)
  const requiresKey = computed(() => !short.value && quota.value?.byok && quota.value.free < (searching.value ? 2 : 1))
  const lookupNotice = computed(() => {
    if (!searching.value || !quota.value?.remaining || session.sending) return ''
    if (short.value) return '今日还剩一次。请关闭查本书，手动引用原文。'
    if (requiresKey.value && quota.value.free === 1)
      return '免费还剩一次。关闭查本书可用这一次，填密钥则整次提问用你的额度。'
    return ''
  })
  watch(searching, () => { session.secret = '' })
  const history = computed(() => followUp(messages.value))
  // Preview, transport and the in-memory receipt share the same snapshot.
  // A late response must not acquire the next question's materials.
  const attachment = computed(() => {
    const sources = picked.value.map((i) => session.evidence.sources[i])
    if (quote.value) sources.push({ passage: quote.value })
    const picture = frame.value.split(',')[1]
    const input = {
      picture,
      text: include.value ? here : '',
      ...Object.fromEntries(
        nearby.filter((item) => attached.value.includes(item.side)).map((item) => [item.side, item.text]),
      ),
      quote: quote.value?.quote || '',
    }
    const prior = carry.value ? history.value : []
    const excerpts = [
      ['上文', input.before],
      [session.hasSelection ? '选段' : '本段', input.text],
      ['下文', input.after],
      [quote.value?.title, input.quote],
      ...sources
        .filter((s) => s.payload)
        .map((s) => [s.payload.kind === 'fact' ? '事实' : '人物所知', s.payload.text]),
    ].filter(([, text]) => text)
    const size = excerpts.reduce((n, [, text]) => n + text.length, 0)
    for (const turn of prior) excerpts.push([turn.question, turn.answer])
    return { body: input, sources, excerpts, size, image: frame.value, prior }
  })
  const attachmentLabel = computed(() => {
    const { size, image, prior } = attachment.value
    return [
      size && '引用 ' + size.toLocaleString() + ' 字符',
      image && '1 张图',
      prior.length && prior.length + ' 轮问答',
      searching.value && '允许查书',
    ].filter(Boolean).join(' · ') || '仅发送问题'
  })
  const sending = computed(() => session.sending || saving.value)
  const allowed = computed(
    () =>
      question.value.trim() &&
      !short.value &&
      !processing.value &&
      !sending.value &&
      !loading.value &&
      !session.preparing &&
      (!session.quota ||
        (quota.value?.model && quota.value.remaining && (!requiresKey.value || session.secret.trim()))),
  )
  let live = true
  onScopeDispose(() => {
    live = false
  })
  watch(
    account,
    async (owner, previous, cleanup) => {
      let cancelled = false
      cleanup(() => {
        cancelled = true
      })
      reply.value = null
      lookups.value = new Map()
      if (previous && previous !== sessionScope()) {
        carry.value = !props.inline
        frame.value = pending.value = issue.value = ''
        if (!chapter || !props.inline) question.value = ''
        quote.value = null
        attached.value = picked.value = []
      }
      messages.value = []
      loading.value = Boolean(owner && target)
      if (!loading.value) return
      try {
        const turns = await library.discussion(owner, target)
        if (!cancelled) {
          const resume = props.intent?.turnId && turns.find((t) => t.id === props.intent.turnId)
          if (resume) {
            const saved = returning
            returning = null
            if (saved?.id === resume.id && saved.owner === owner && saved.target === target) {
              const current = await sourcesCurrent(chapter.bookId, saved.lookup)
              if (cancelled) return
              if (current) lookups.value.set(resume.id, saved.lookup)
              else issue.value = '引用章节已改动，需重新查书。'
            }
            reply.value = { ...resume, excerpts: [], lookup: lookups.value.get(resume.id) }
            carry.value = true
          }
          messages.value = turns
        }
      } catch (e) {
        if (!cancelled) issue.value = '读取本机对话失败。' + e.message
      } finally {
        if (!cancelled) loading.value = false
      }
    },
    { immediate: true },
  )

  async function clear() {
    const owner = account.value
    const last = messages.value.at(-1)?.id
    try {
      await showConfirmDialog({
        title: '清空这段对话？',
        message: '只清除这台设备上的问答，保留已采用的文字和图片。',
        confirmButtonText: '清空对话',
      })
    } catch {
      return
    }
    if (owner !== account.value || !live || sending.value) return
    saving.value = true
    try {
      if (target) await library.changeDiscussion({ owner, target, last })
      if (owner === account.value) {
        messages.value = []
        reply.value = null
        lookups.value = new Map()
      }
      issue.value = ''
    } catch (e) {
      issue.value = e.message
    } finally {
      saving.value = false
    }
  }
  async function send() {
    if (!allowed.value) return
    if (!session.quota) return session.prepare()
    const owner = account.value
    const prompt = question.value.trim()
    const destination = session.destination
    const { body, sources, excerpts, image, prior } = attachment.value
    if (
      destination &&
      prior.length &&
      messages.value.slice(-prior.length).some((m) => m.destination !== destination)
    ) {
      processing.value = true
      try {
        const label = quota.value.provider || quota.value.model
        await showConfirmDialog({
          title: '带上之前的对话？',
          message:
            '将把最近 ' +
            prior.length +
            ' 轮问答发给 ' +
            label +
            '。\n' +
            prior.map((t) => '「' + t.question.slice(0, 26) + '」').join('\n'),
          confirmButtonText: '继续发送',
          cancelButtonText: '返回',
        })
      } catch {
        return
      } finally {
        processing.value = false
      }
      if (!live || !allowed.value || owner !== account.value || session.destination !== destination) return
    }
    const input = { ...body, instruction: prompt, history: prior }
    const previous = reply.value
    reply.value = null
    pending.value = prompt
    question.value = ''
    issue.value = ''
    const sent = input.text && chapter ? { start: passage.start, end: passage.end } : undefined
    const result = await session.exchange(input, sources, sent)
    pending.value = ''
    if (!live || account.value !== owner) return
    if (!result) {
      reply.value = previous
      question.value = prompt
      return
    }
    const turn = {
      id: crypto.randomUUID(),
      question: prompt,
      answer: result.text,
      model: result.model,
      provider: result.provider,
      destination,
      usage: result.usage,
      tokens: result.tokens,
      elapsedMs: result.elapsedMs,
      inputChars: result.inputChars,
      image: Boolean(input.picture),
    }
    const last = messages.value.at(-1)?.id
    messages.value = [...messages.value, turn].slice(-20)
    if (result.lookup) {
      result.lookup.groups = answerSources(prompt, result.lookup)
      result.lookup.view = reactive(answerView(result.lookup.groups))
      lookups.value.set(turn.id, result.lookup)
      for (const id of lookups.value.keys())
        if (!messages.value.some((m) => m.id === id)) lookups.value.delete(id)
    }
    // Review what was sent without adding the manuscript or picture to the saved thread.
    if (props.inline) {
      reply.value = { ...turn, excerpts, lookup: lookups.value.get(turn.id), picture: image }
    }
    carry.value = true
    question.value = frame.value = ''
    attached.value = picked.value = []
    quote.value = null
    if (!target) return
    saving.value = true
    try {
      await library.changeDiscussion({ owner, target, last, turn })
    } catch (e) {
      if (owner === account.value) issue.value = '回复未保存在本机。' + e.message
    } finally {
      saving.value = false
    }
  }
  async function take(text) {
    if (sending.value || !text.trim()) return
    saving.value = true
    try {
      await session.verify([])
      if (live) await props.apply({ text, start: selection.end, end: selection.end, mode: 'continue' })
    } catch (e) {
      issue.value = e.message
    } finally {
      saving.value = false
    }
  }
  return {
    keepSources(id) {
      const lookup = lookups.value.get(id)
      returning = lookup && { id, owner: account.value, target, lookup }
    },
    lookup: computed({
      get: () => session.lookup,
      set: (value) => {
        session.lookup = value
      },
    }),
    here,
    nearby,
    attached,
    include,
    question,
    frame,
    quote,
    picked,
    carry,
    messages,
    lookups,
    reply,
    pending,
    processing,
    saving,
    issue,
    loading,
    quota,
    requiresKey,
    lookupNotice,
    attachmentLabel,
    history,
    sending,
    allowed,
    send,
    take,
    clear,
  }
}
