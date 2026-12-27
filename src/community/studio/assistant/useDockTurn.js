import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useManuscriptTrial } from './useManuscriptTrial'
import { useDiscussion } from './useDiscussion'
import { me, preview } from '../../shell/runtime/scope'

// The dock is mounted for this target, not for the lifetime of the keyboard,
// references picker or optional long discussion.
export function useDockTurn(props, emit) {
  const trial = useManuscriptTrial({
    ...props,
    inline: true,
    async jump(source) {
      if (source.turnId && source.chapter.key !== props.chapter.key) conversation.keepSources(source.turnId)
      await props.jump(source)
      panel.value = ''
      emit('fold')
    },
  })
  const session = reactive(trial)
  const conversation = useDiscussion({ ...props, session, inline: true })
  const chat = reactive(conversation)
  const typing = ref(!props.intent)
  const detached = computed(() => props.changed || props.moved)
  const editMode = computed(() => (props.selected ? 'rewrite' : 'continue'))
  const panel = ref(''), prompt = ref()
  const ask = computed(() => session.mode === 'ask')
  const quota = computed(() => (ask.value ? chat.quota : session.quota))
  const keyNeeded = computed(() => ask.value ? chat.requiresKey : quota.value?.byok && !quota.value.free)
  const busy = computed(() => chat.sending || session.applying || chat.processing)
  const field = computed({
    get: () => (ask.value ? chat.question : session.instruction),
    set: (value) => {
      if (ask.value) chat.question = value
      else session.instruction = value
    },
  })
  const reply = computed(() => {
    if (ask.value) return session.partial || chat.reply?.answer
    const item = session.candidate
    if (!item) return ''
    if (!session.checking) return item.text
    const finding = item.findings[0]
    if (!finding) return '所选材料中没有发现新的疑点。'
    const basis = item.sources[finding.basis - 1]?.payload.text
    return (
      '「' +
      finding.quote +
      '」' +
      (finding.kind === 'contradiction' && basis ? '与“' + basis + '”不符。' : finding.reason)
    )
  })
  const composing = ref(false)
  const hasWork = computed(() =>
    Boolean(
      busy.value ||
      field.value.trim() ||
      chat.question.trim() ||
      chat.frame ||
      chat.quote ||
      chat.picked.length ||
      chat.attached.length ||
      session.marked.length ||
      reply.value ||
      session.error ||
      chat.issue,
    ),
  )
  const canSend = computed(
    () =>
      !composing.value &&
      !detached.value &&
      session.ready &&
      (!preview.value || session.models.selected?.personal) &&
      !session.preparing &&
      !busy.value &&
      (!session.quota ||
        (quota.value?.model && quota.value.remaining && (!keyNeeded.value || session.secret.trim()))) &&
      (ask.value ? chat.allowed : !!session.excerpt),
  )
  const sourceLabel = computed(() => {
    const lookup = chat.reply?.lookup
    if (!lookup) return chat.reply?.excerpts.length || chat.reply?.picture ? '引用' : '详情'
    if (!lookup.records.length) return '未查书'
    if (lookup.passages.length) return lookup.passages.length + ' 处原文'
    if (lookup.records.some(r => r.cards?.length)) return '查到设定'
    return lookup.records.every(r => r.ok) ? '未找到' : '查书失败'
  })
  const cited = computed(() => ask.value && chat.reply)
  const problem = computed(
    () =>
      session.error ||
      chat.issue ||
      (ask.value && chat.lookupNotice) ||
      (chat.frame && session.quota?.personal && !quota.value?.model
        ? '此模型不支持看图，请移除附图或另选模型。'
        : (session.quota && !quota.value?.model) ||
            (session.models.choice && !session.models.selected && !session.preparing)
          ? '请重新选择可用模型。'
          : '') ||
      (typing.value && quota.value && !quota.value.remaining ? '当前模型额度已用完。' : '') ||
      (ask.value && chat.here.length > 3000 && !chat.include ? '选文超过 3,000 字，本次不会发送选文。' : ''),
  )
  const canApply = computed(() => !detached.value && !busy.value)
  // A new position gets a fresh excerpt and evidence list. Never carry source
  // indices or a proposed edit to a different range.
  function restart(mode = ask.value ? 'ask' : session.checking ? 'check' : editMode.value) {
    emit('restart', {
      mode,
      question: chat.question,
      frame: chat.frame,
      quote: chat.quote,
      instruction: session.instruction,
    })
  }
  if (props.intent?.turnId) {
    watch(
      () => chat.loading,
      (loaded) => {
        if (!loaded && !chat.reply) typing.value = true
      },
      { once: true },
    )
  } else if (props.intent) {
    const { mode, question, frame, quote, instruction } = props.intent
    chat.question = question
    chat.frame = frame
    chat.quote = quote
    watch(
      trial.ready,
      () => {
        if (!props.open || detached.value) return
        if (mode === 'full') return openPanel(mode)
        begin(mode)
        if (mode !== 'ask') session.instruction = instruction
      },
      { once: true },
    )
  }
  function begin(mode) {
    if (detached.value) return restart(mode)
    session.choose(mode)
    chat.issue = ''
    if (mode === 'check' && session.excerpt) panel.value = 'refs'
    typing.value = true
    if (mode !== 'check')
      nextTick(() => {
        prompt.value?.focus({ preventScroll: true })
        emit('reveal')
      })
  }
  function fold() {
    if (!panel.value && !session.applying) emit(hasWork.value ? 'fold' : 'dismiss')
  }
  function goBack() {
    if (panel.value) return
    if (session.sending) return session.stop()
    if (typing.value && (reply.value || !ask.value)) {
      typing.value = false
      return
    }
    fold()
  }
  function openPanel(name) {
    if (name === 'model' && !session.models.catalog && !preview.value && !session.preparing)
      void session.prepare(false)
    panel.value = name
  }
  function dismissPanel() {
    if (panel.value === 'full') typing.value = Boolean(field.value && !reply.value)
    panel.value = ''
  }
  const followEdit = computed(
    () =>
      session.hasSelection &&
      chat.reply &&
      chat.reply.destination === session.destination &&
      !chat.frame &&
      !keyNeeded.value,
  )
  const rewriteWithReply = ref(false)
  function followSuggestion() {
    if (!followEdit.value || !canApply.value) return
    session.choose('rewrite')
    session.instruction = '根据上次答复，只改这一处'
    rewriteWithReply.value = true
    typing.value = true
    nextTick(() => prompt.value?.focus({ preventScroll: true }))
  }
  async function send() {
    if (!canSend.value) return
    if (session.checking && !session.marked.length) return openPanel('refs')
    if (!session.quota) return session.prepare()
    if (!ask.value && !session.excerpt) return
    if (
      ask.value &&
      followEdit.value &&
      chat.carry &&
      /^(?:请)?只改这(?:一)?(?:处|句|段)[。！!]?$/u.test(chat.question.trim())
    ) {
      session.choose('rewrite')
      session.instruction = chat.question.trim()
      chat.question = ''
      rewriteWithReply.value = true
    }
    typing.value = false
    if (ask.value) await chat.send()
    else
      await session.generate(
        rewriteWithReply.value && followEdit.value && session.mode === 'rewrite' ? chat.reply : null,
      )
    if (!reply.value) typing.value = true
  }
  function discard() {
    if (ask.value) {
      chat.reply = null
      chat.carry = false
    } else session.candidate = null
    session.error = chat.issue = ''
    typing.value = false
  }
  watch(
    () => me.value?.id,
    (_, old) => {
      if (old) emit('dismiss')
    },
  )
  return {
    trial, session, chat, ask, quota, keyNeeded, busy, typing, composing, field, reply, hasWork,
    detached, editMode, panel, prompt, canSend, canApply, restart, begin, fold, goBack, openPanel,
    sourceLabel, cited, problem, followEdit, rewriteWithReply, followSuggestion, send, discard,
    conversation, dismissPanel,
  }
}
