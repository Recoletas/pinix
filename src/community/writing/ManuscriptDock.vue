<script setup>
import { computed, defineAsyncComponent, nextTick, reactive, ref, watch, watchEffect } from 'vue'
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  Maximize2,
  MessageSquareText,
  Square,
  X,
} from 'lucide-vue-next'
import { useManuscriptTrial } from './useManuscriptTrial'
import { useDiscussion } from './useDiscussion'
import { modelLabel } from '../useWritingModels'
import { me, preview } from '../state'
import Sheet from '../Sheet.vue'
import AssistantModels from './AssistantModels.vue'
import Discussion from './Discussion.vue'
import TrialMaterials from './TrialMaterials.vue'
import './worldLookup.css'

const CreativeTools = defineAsyncComponent(() => import('./CreativeTools.vue'))
const props = defineProps({
  chapter: Object,
  selection: Object,
  intent: Object,
  selected: Boolean,
  matches: Function,
  apply: Function,
  photos: Function,
  jump: Function,
  changed: Boolean,
  moved: Boolean,
  open: Boolean,
})
const emit = defineEmits(['fold', 'dismiss', 'locate', 'restart', 'reveal'])
// The dock is mounted for this target, not for the lifetime of the keyboard,
// references picker or optional long discussion.
const trial = useManuscriptTrial({
  ...props,
  inline: true,
  async jump(source) {
    await props.jump(source)
    panel.value = ''
    emit('fold')
  },
})
const session = reactive(trial)
const conversation = useDiscussion({ ...props, session, inline: true })
const chat = reactive(conversation)
const typing = ref(false)
const detached = computed(() => props.changed || props.moved)
const editMode = computed(() => (props.selected ? 'rewrite' : 'continue'))
const panel = ref(''),
  child = ref(),
  prompt = ref(),
  output = ref()
const overflow = ref(false),
  short = ref(false)
const ask = computed(() => session.mode === 'ask')
const quota = computed(() => (ask.value ? chat.quota : session.quota))
const keyNeeded = computed(() => quota.value?.byok && !quota.value.free)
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
const cited = computed(() => ask.value && (chat.reply?.excerpts.length || chat.reply?.picture))
const composing = ref(false)
const problem = computed(
  () =>
    session.error ||
    chat.issue ||
    (session.quota && !quota.value?.model ? '请重新选择可用模型。' : '') ||
    (typing.value && quota.value && !quota.value.remaining ? '当前模型额度已用完。' : '') ||
    (ask.value && chat.here.length > 3000 && !chat.include ? '选文超过 3,000 字，本次不会发送选文。' : ''),
)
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
const scope = computed(() => {
  if (detached.value) return '原引用'
  if (ask.value) {
    const name = chat.include ? (session.hasSelection ? '选段' : '本段') : '引用'
    const count =
      chat.attached.length +
      chat.picked.length +
      Number(!!chat.quote) +
      Number(!!chat.frame) +
      Number(chat.carry && chat.history.length > 0)
    return name + (count ? ' +' + count : '')
  }
  const continuing = session.mode === 'continue'
  const before = session.before && !!session.excerpt?.before
  const after = session.after && !!session.excerpt?.after
  const name = continuing ? (before ? '上文' : '引用') : session.hasSelection ? '选段' : '本段'
  const count = session.marked.length + Number(after) + Number(!continuing && before)
  return name + (count ? ' +' + count : '')
})
const sheetTitle = computed(
  () =>
    child.value?.title ||
    {
      full: '助手',
      refs: '本次引用',
      cited: '本次引用',
      model: '选择模型',
      compare: '对照修改',
      snapshot: '本次回复',
    }[panel.value],
)
const canSend = computed(
  () =>
    !composing.value &&
    !detached.value &&
    session.ready &&
    !preview.value &&
    !session.preparing &&
    !busy.value &&
    (!session.quota ||
      (quota.value?.model && quota.value.remaining && (!keyNeeded.value || session.secret.trim()))) &&
    (ask.value ? chat.allowed : !!session.excerpt),
)
const canApply = computed(() => !detached.value && !busy.value)
const adoption = computed(() => (session.mode === 'rewrite' ? '替换选段' : '插入正文'))
const showResult = computed(() => !typing.value && !!reply.value)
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
if (props.intent) {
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
  if (typing.value) {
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
async function send() {
  if (!canSend.value) return
  if (session.checking && !session.marked.length) return openPanel('refs')
  if (!session.quota) return session.prepare()
  if (!ask.value && !session.excerpt) return
  typing.value = false
  if (ask.value) await chat.send()
  else await session.generate()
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
watchEffect(
  (cleanup) => {
    const root = output.value?.closest('.manuscript-page')
    const input = root?.querySelector('.writing-input')
    if (!props.open || !input) return
    const el = output.value
    const measure = () => {
      const line = parseFloat(getComputedStyle(input).lineHeight)
      short.value = root.clientHeight < 48 + 48 + 33 + line * 4 + 76
      overflow.value = !short.value && el.scrollHeight > el.clientHeight + 1
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(el)
    measure()
    cleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)
defineExpose({ fold, goBack, hasWork, busy, panel, applying: trial.applying })
</script>
<template>
  <section v-show="open" aria-label="随文助手" class="manuscript-dock" @keydown.esc.prevent.stop="goBack">
    <p v-if="preview && typing" class="dock-warning">
      离线试读中，<router-link to="/settings#connection" class="link">连接服务</router-link>后可发送。
    </p>
    <p v-if="problem" class="dock-warning" role="alert">{{ problem }}</p>
    <p v-if="showResult" ref="output" class="dock-reply" :class="{ condensed: short }" aria-live="polite">
      {{ reply }}
    </p>
    <div v-if="busy" class="inline-actions">
      <button aria-label="收起助手" @click="fold"><ChevronDown /></button>
      <span class="spacer" role="status">{{ session.applying ? '正在保存…' : '正在回复…' }}</span>
      <button v-if="session.sending" aria-label="停止回复" @click="session.stop"><Square /></button>
    </div>
    <div v-else-if="showResult && detached" class="inline-actions">
      <button aria-label="放弃本次建议" @click="discard"><X /></button>
      <span v-if="changed" class="quiet">原文已改</span>
      <button v-else class="link" @click="emit('locate')">回到原句</button>
      <button class="grow" @click="restart()">用新位置</button>
      <button v-if="cited" aria-label="查看本次引用" @click="openPanel('cited')">引用</button>
      <button @click="openPanel('snapshot')" aria-label="查看回复"><Maximize2 /></button>
      <button aria-label="收起助手" @click="fold"><ChevronDown /></button>
    </div>
    <div v-else-if="showResult" class="inline-actions">
      <button aria-label="放弃建议" @click="discard"><X /></button>
      <button v-if="ask" class="grow" @click="begin('ask')">追问</button>
      <button v-else-if="!session.checking" class="grow" @click="typing = true">再改</button>
      <span v-else class="spacer" />
      <button v-if="cited" aria-label="查看本次引用" @click="openPanel('cited')">引用</button>
      <button v-if="ask || session.checking" class="link" @click="openPanel('full')">
        {{ short || overflow || session.checking ? '查看回复' : '展开讨论' }}
      </button>
      <button v-else-if="short || overflow" class="link" @click="openPanel('compare')">
        {{ short ? '查看建议' : '对照修改' }}
      </button>
      <button v-else class="link" :disabled="!canApply" @click="session.adopt">
        <Check />{{ adoption }}
      </button>
      <button aria-label="收起助手" @click="fold"><ChevronDown /></button>
    </div>
    <form v-else-if="typing" @submit.prevent="send">
      <label v-if="keyNeeded && quota.remaining" class="row secure">
        本次密钥<input v-model="session.secret" type="password" autocomplete="off" aria-label="本次密钥" />
      </label>
      <div class="inline-actions">
        <button type="button" aria-label="返回助手操作" @click="goBack"><ChevronLeft /></button>
        <button
          type="button"
          aria-label="本次引用"
          :disabled="!session.ready"
          class="scope"
          @click="openPanel('refs')"
        >
          {{ scope }}<ChevronDown />
        </button>
        <textarea
          v-model="field"
          rows="1"
          @compositionstart="composing = true"
          @compositionend="composing = false"
          ref="prompt"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          :aria-label="ask ? '问助手' : '助手要求'"
          :maxlength="ask ? 1000 : 500"
          :placeholder="ask ? (chat.reply ? '继续问…' : '想问什么？') : session.hint"
        />
        <button type="button" aria-label="选择模型" :title="modelLabel(quota)" @click="openPanel('model')">
          <MessageSquareText />
        </button>
        <button v-if="detached" type="button" class="link retarget" :disabled="composing" @click="restart()">
          {{ selected ? '用选段' : ask || session.checking ? '用本段' : '从此接写' }}
        </button>
        <button
          v-else
          type="submit"
          class="link"
          :aria-label="ask ? '发送提问' : '发送试写'"
          :disabled="!canSend"
        >
          <ArrowUp />
        </button>
      </div>
    </form>
    <div v-else class="inline-actions">
      <button aria-label="收起助手" @click="fold"><ChevronDown /></button>
      <button class="grow" @click="begin('ask')">问一句</button>
      <button class="grow" :disabled="!session.ready" @click="begin(editMode)">
        {{ selected ? '微调' : '接写' }}
      </button>
      <button
        v-if="chapter.kind === 'chapter'"
        class="grow"
        :disabled="!session.ready"
        @click="begin('check')"
      >
        核对
      </button>
      <button aria-label="展开助手" @click="detached ? restart('full') : openPanel('full')">
        <Maximize2 />
      </button>
    </div>
  </section>
  <Sheet
    :show="!!panel"
    :title="sheetTitle"
    :full="panel === 'full'"
    :context="chapter.value.title"
    :stretch="panel === 'refs' || panel === 'compare'"
    :go-back="child?.back"
    @close="dismissPanel"
  >
    <template v-if="child?.back" #leading
      ><button aria-label="上一级" @click="child.back"><ChevronLeft /></button
    ></template>
    <CreativeTools
      v-if="panel === 'full'"
      ref="child"
      start="trial"
      :chapter="chapter"
      :selection="selection"
      :matches="matches"
      :apply-trial="apply"
      :jump="jump"
      :apply="photos"
      :controller="trial"
      :conversation="conversation"
    />
    <AssistantModels
      v-else-if="panel === 'model'"
      ref="child"
      :session="session"
      :picture="ask && !!chat.frame"
      @detach="chat.frame = ''"
      @close="dismissPanel"
    />
    <Discussion
      v-else-if="panel === 'refs' && ask"
      ref="child"
      :session="session"
      :chapter="chapter"
      :selection="selection"
      :conversation="conversation"
      v-model:secret="session.secret"
      references-only
      @done="dismissPanel"
    />
    <section v-else-if="panel === 'snapshot'" class="stack sent-context">
      <small>{{ ask ? chat.reply.question : '原文' }}</small>
      <p v-if="!ask">{{ session.excerpt.text || session.excerpt.before }}</p>
      <p>{{ reply }}</p>
    </section>
    <section v-else-if="panel === 'cited' && chat.reply" class="stack sent-context">
      <h3>{{ chat.reply.question }}</h3>
      <article v-for="([name, text], index) in chat.reply.excerpts" :key="index">
        <small>{{ name }}</small>
        <p>{{ text }}</p>
      </article>
      <img v-if="chat.reply.picture" :src="chat.reply.picture" alt="本次附图" />
    </section>
    <section v-else-if="panel === 'refs' && session.excerpt" class="stack trial-refs">
      <p v-if="session.excerpt.text">{{ session.excerpt.text }}</p>
      <small v-if="session.checking && !session.evidence.sources.length"
        >本段还没有能核实的事实或人物见闻。</small
      >
      <TrialMaterials :trial="trial" />
      <button class="action" @click="dismissPanel">完成</button>
    </section>
    <section v-else-if="panel === 'compare' && session.candidate" class="stack">
      <small v-if="session.mode === 'rewrite'">原文</small>
      <p v-if="session.mode === 'rewrite'" class="original">{{ session.excerpt.text }}</p>
      <label>建议文字<textarea v-model="session.candidate.text" rows="6" spellcheck="false" /></label>
      <button class="action" :disabled="!canApply || !session.candidate.text.trim()" @click="session.adopt">
        {{ adoption }}
      </button>
      <p v-if="session.error" role="alert">{{ session.error }}</p>
    </section>
  </Sheet>
</template>
<style scoped>
.manuscript-dock {
  flex: none;
  border-top: 1px solid var(--hairline-soft);
  background: var(--surface-workbench);
  color: var(--text-secondary);
  font-size: 14px;
}
.inline-actions {
  display: flex;
  align-items: center;
  padding: 1px 5px;
  min-height: 47px;
}
.inline-actions .grow {
  flex: 1;
  color: var(--text-primary);
  white-space: nowrap;
}
.inline-actions .retarget {
  font-size: 13px;
  white-space: nowrap;
}
.inline-actions .scope {
  flex: none;
  color: var(--accent);
  font-size: 13px;
  padding-inline: 0 6px;
  gap: 2px;
}
.scope svg {
  width: 14px;
}
.inline-actions textarea {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  field-sizing: content;
  max-height: 86px;
  overflow: auto;
  resize: none;
  padding: 7px 4px;
  color: var(--text-primary);
  font: 16px/24px var(--font-interface);
  border: 0;
  background: transparent;
}
.inline-actions textarea:focus-visible {
  outline: 0;
}
.inline-actions textarea::placeholder {
  color: var(--text-muted);
}
.dock-reply,
.dock-warning {
  padding: 9px var(--gutter) 0;
  line-height: 1.65;
  color: var(--text-primary);
}
.dock-reply {
  font: 16px/1.65 var(--font-body);
  white-space: pre-wrap;
  max-height: calc(4.95em + 9px);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.dock-reply.condensed {
  display: none;
}
.dock-warning {
  font-size: 13px;
  color: var(--text-secondary);
  max-height: 4.2em;
  overflow: auto;
}
.secure {
  padding: 6px 14px 0;
  white-space: nowrap;
}
.sent-context img {
  max-width: 100%;
  max-height: 40dvh;
  object-fit: contain;
}
.sent-context p {
  font: 16px/1.75 var(--font-body);
  margin-top: 4px;
}
.sent-context p,
.original,
.trial-refs p {
  white-space: pre-wrap;
}
</style>
