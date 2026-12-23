import { computed, ref, shallowRef, watch, onScopeDispose } from 'vue'
import { showConfirmDialog } from 'vant'
import { library } from '../../services/writing/privateLibrary'
import { followUp } from '../../services/writing/discussion'
import { sketchPassage } from '../../services/writing/sceneSketch'
import { me, sessionScope } from '../state'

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
  const picked = ref([])
  const quote = shallowRef()
  const carry = ref(!props.inline)
  const reply = shallowRef()
  const messages = shallowRef([])
  const pending = ref('')
  const processing = ref(false)
  const saving = ref(false)
  const issue = ref('')
  const loading = ref(false)
  const target = props.standalone ? 'writing' : chapter?.seq ? chapter.key : null
  const account = computed(() => (me.value ? sessionScope() : ''))
  const quota = computed(() => (frame.value ? session.quota?.vision : session.quota))
  const requiresKey = computed(() => quota.value?.byok && !quota.value.free)
  // An explicit follow-up in the dock carries this exchange, not earlier selections.
  const history = computed(() => followUp(props.inline && reply.value ? [reply.value] : messages.value))
  const sending = computed(() => session.sending || saving.value)
  const allowed = computed(
    () =>
      question.value.trim() &&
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
      if (previous) {
        carry.value = !props.inline
        frame.value = pending.value = question.value = issue.value = ''
        quote.value = null
        attached.value = picked.value = []
      }
      messages.value = []
      loading.value = Boolean(owner && target)
      if (!loading.value) return
      try {
        const turns = await library.discussion(owner, target)
        if (!cancelled) messages.value = turns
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
    const sources = picked.value.map((i) => session.evidence.sources[i])
    if (quote.value) sources.push({ passage: quote.value })
    const picture = frame.value.split(',')[1]
    const input = {
      instruction: prompt,
      picture,
      text: include.value ? here : '',
      ...Object.fromEntries(
        nearby.filter((item) => attached.value.includes(item.side)).map((item) => [item.side, item.text]),
      ),
      quote: quote.value?.quote || '',
      history: carry.value ? history.value : [],
    }
    const previous = reply.value
    reply.value = null
    pending.value = prompt
    question.value = ''
    issue.value = ''
    const result = await session.exchange(input, sources)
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
      tokens: result.tokens,
      elapsedMs: result.elapsedMs,
      inputChars: result.inputChars,
      image: Boolean(picture),
    }
    const last = messages.value.at(-1)?.id
    messages.value = [...messages.value, turn].slice(-20)
    // Review what was sent without adding the manuscript or picture to the saved thread.
    if (props.inline) {
      const excerpts = [
        ['上文', input.before],
        [session.hasSelection ? '选段' : '本段', input.text],
        ['下文', input.after],
        [quote.value?.title, input.quote],
        ...sources
          .filter((s) => s.payload)
          .map((s) => [s.payload.kind === 'fact' ? '事实' : '人物所知', s.payload.text]),
        ...input.history.map((t) => [t.question, t.answer]),
      ].filter(([, text]) => text)
      reply.value = { ...turn, excerpts, picture: frame.value }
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
    reply,
    pending,
    processing,
    saving,
    issue,
    loading,
    quota,
    requiresKey,
    history,
    sending,
    allowed,
    send,
    take,
    clear,
  }
}
