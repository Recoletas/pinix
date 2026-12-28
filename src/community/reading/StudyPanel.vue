<script setup>
import {
  computed,
  nextTick,
  onScopeDispose,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { showConfirmDialog } from 'vant'
import { studyPlan, studyPacket, destination, settle } from '../../services/reading/readingStudy'
import { readingSlices } from '../../services/reading/studySlices'
import { deltaVersion, worldMode } from '../../services/reading/worldDelta'
import { citedPeople, readNotes, visibleNotes } from '../../services/reading/studyEvidence'
import { sessionScope } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import { graphView } from '../world/public/worldView'
import { useTrialSession } from '../studio/public/useTrialSession'
import { modelLabel } from '../studio/public/useWritingModels'
import AssistantModels from '../studio/public/AssistantModels.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import StudySources from './StudySources.vue'
import SourceLines from './public/SourceLines.vue'
import RelationGraph from '../world/public/LazyRelationGraph'
const props = defineProps({
  study: Object,
  book: Object,
  text: Object,
  through: Number,
  data: Object,
  ask: Boolean,
  earlier: Boolean,
  focus: String,
})
const emit = defineEmits(['source', 'updated'])
function showLine(line) {
  active.value = line.id
  emit('source', line)
}
const { study } = props
const session = reactive(useTrialSession({ task: props.ask ? 'reading' : 'world' }))
const model = computed(() => session.models.selected)
const picker = ref(),
  choosing = ref(false),
  setting = ref(false),
  preparing = ref(false)
const question = ref(props.ask && props.focus ? '「' + props.focus + '」在前文是怎么写的？' : ''),
  range = ref(question.value ? '已读中找' : !props.ask && props.earlier ? '近三章已读' : '本章'),
  chapters = ref(3),
  tokens = ref(24000),
  issue = ref('')
const plan = shallowRef()
const base = shallowRef()
const slice = ref(-1)
const slices = computed(() => {
  const full = base.value
  if (!full?.delta || full.sources.length !== 1 || full.length <= 1100) return []
  return readingSlices(full.sources)
})
const shown = computed(() => {
  const part = slices.value[slice.value]
  return part ? { sources: [part], length: part.raw.length, delta: true } : base.value
})
function pick(index) {
  slice.value = index
  select(shown.value.sources)
}
const limit = computed(() => {
  const p = plan.value
  if (!p?.sources.length) return '至少选一段原文。'
  if (p.sources.length > 24) return '一次最多发送 24 段，请减少选段。'
  if (p.tooBig) return '已超出模型上下文，请减少选段。'
  return ''
})
function select(sources, excluded = plan.value.excluded) {
  const original = base.value
  // The preview is newest-first, the stored roster is oldest-first.
  plan.value = studyPacket(original, model.value, sources, original.cards?.slice().reverse(), excluded)
}
function omit(excluded) {
  select(plan.value.sources, excluded)
}
const roster = ref(false)
const label = computed(
  () => ({ tools: '工具整理', schema: '严格 JSON 整理', quotes: '摘录原句' })[worldMode(model.value)],
)
const modeAction = computed(() => {
  if (worldMode(model.value) !== 'quotes') return '调整整理方式'
  const previous = model.value?.world
  return previous && previous.version !== deltaVersion && previous.mode !== 'quotes'
    ? '新版整理需重新验证'
    : '验证模型以整理关系'
})
async function configure() {
  const item = model.value
  choosing.value = true
  await nextTick()
  picker.value?.configure(item.personal, item)
}
const input = ref()
const lifetime = new AbortController()
function askAgain() {
  study.reply = null
  question.value = ''
  list.value = expanded.value = false
  active.value = ''
  view = graphView()
  study.warning = ''
  nextTick(() => input.value?.focus())
}
const reply = computed(() =>
  study.reply?.end === props.through && !!study.reply.question === props.ask ? study.reply : null,
)
const lines = shallowRef([])
const graph = ref()
const list = ref(false)
let view = graphView()
const cast = computed(
  () =>
    props.ask && !options.pure && reply.value?.layout === 'people' && citedPeople(lines.value, props.data),
)
const sequence = computed(() => reply.value?.layout === 'timeline' && lines.value.length > 1)
const caption = computed(() => {
  if (!props.ask) return '已读纪事'
  if (reply.value?.local) return '本机查词'
  if (cast.value && !list.value) return '同段人物'
  if (sequence.value) return '按原文顺序'
  return reply.value?.layout === 'compare' && lines.value.length === 2 ? '原句对读' : '出处'
})
function readPerson(id) {
  const first = cast.value.nearby.get(id).values().next().value
  showLine(first.evidence[0].source)
}
const expanded = ref(false)
const long = computed(
  () => reply.value?.answer && (reply.value.answer.length > 48 || reply.value.answer.split('\n').length > 2),
)
const active = ref('')
const receipt = computed(() => study.state?.receipts.findLast((r) => r.end <= props.through))
const revise = computed(() => {
  const last = receipt.value
  return !props.ask && last?.failed && last.end === props.through && last.model === model.value?.model &&
    last.mode === worldMode(model.value)
})
const scope = computed(() => props.data.chapters.at(-1))
const complete = computed(
  () =>
    scope.value &&
    (props.text.chapters[Number(scope.value.id) + 1]?.offset ?? props.text.length) <= props.through,
)
const title = computed(() =>
  choosing.value
    ? picker.value?.title || '选择模型'
    : setting.value
      ? '随读自动更新'
      : plan.value
        ? '确认发送'
        : '',
)
const message = computed(() => issue.value || session.error || study.warning)
const descriptions = computed(() => [...new Set(plan.value.sources.map((s) => s.title))])
const count = ref(6)
const notes = computed(() =>
  visibleNotes((props.ask ? reply.value?.items : study.state?.notes) || [], props.through, props.data),
)
const results = computed(() => notes.value.slice(-count.value))
watch(
  results,
  async (items, old, cleanup) => {
    let current = true
    cleanup(() => {
      current = false
    })
    lines.value = []
    try {
      const rows = await readNotes(props.text, props.data.chapters, items)
      if (current) lines.value = rows
    } catch (e) {
      if (current) issue.value = e.message
    }
  },
  { immediate: true },
)
watch([sessionScope, () => props.through, () => props.book.id, () => destination(model.value)], () => {
  base.value = null
  plan.value = null
  setting.value = roster.value = false
  issue.value = ''
})
watch(sessionScope, () => {
  question.value = ''
  choosing.value = false
})
onScopeDispose(() => {
  lifetime.abort()
  if (study.busy === 'manual') study.stop()
})
function back() {
  if (choosing.value) {
    if (picker.value?.back) picker.value.back()
    else choosing.value = false
  } else if (plan.value) plan.value = null
  else if (setting.value) setting.value = false
  else if (graph.value?.back()) return true
  else return false
  issue.value = ''
  return true
}
async function preview(redo = false) {
  if (!model.value) {
    choosing.value = true
    return
  }
  const owner = sessionScope()
  const item = model.value
  const through = props.through
  const id = props.book.id
  const request = props.ask ? question.value.trim() : ''
  const scope = range.value
  const excluded = plan.value?.excluded
  study.warning = ''
  issue.value = ''
  preparing.value = true
  try {
    const state = await study.update()
    const proposal = await studyPlan(props.book, props.text, state, item, through, {
      earlier: scope === '近三章已读',
      readIndex: scope === '已读中找' ? props.data.names : null,
      question: request,
      signal: lifetime.signal,
      redo,
    })
    if (lifetime.signal.aborted || owner !== sessionScope() || destination(item) !== destination(model.value)
      || through !== props.through || id !== props.book.id || scope !== range.value || (props.ask && request !== question.value.trim())) return
    if (!proposal) {
      plan.value = null
      if (props.ask || redo) throw Error('选定范围没有可发送的原文。')
      issue.value = '已整理过这些片段'
      return
    }
    slice.value = -1
    base.value = plan.value = { ...proposal, owner }
    if (excluded?.length) omit(excluded)
  } catch (e) {
    plan.value = null
    issue.value = e.message
  } finally {
    preparing.value = false
  }
}
async function send() {
  if (limit.value) return
  const confirmed = plan.value
  plan.value = null
  expanded.value = false
  const batch = await study.run(confirmed)
  if (batch) emit('updated', batch)
}
async function resume() {
  const id = study.state.pending.id
  const yes = await showConfirmDialog({
    title: '上次请求可能已计费',
    message: '请先核对供应商用量。结束记录会暂停自动更新，不会再次发送。',
    confirmButtonText: '结束记录',
  }).then(
    () => true,
    () => false,
  )
  if (yes) await study.update((s) => settle(s, id, {}))
}
async function authorize() {
  if (
    !Number.isSafeInteger(chapters.value) ||
    chapters.value < 1 ||
    !Number.isSafeInteger(tokens.value) ||
    tokens.value < 1
  ) {
    issue.value = '请填写每日章数和用量上限。'
    return
  }
  issue.value = ''
  await study.authorize(chapters.value, tokens.value, roster.value)
  setting.value = false
}
defineExpose({ back, title })
</script>
<template>
  <AssistantModels v-if="choosing" ref="picker" :session="session" @close="choosing = false" />
  <div v-else class="study" :class="{ illustrated: cast || sequence }">
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="plan">
      <div class="source-heading">
        <h3>{{ descriptions.length > 2 ? descriptions.length + ' 章已读原文' : descriptions.join(' · ') }}</h3>
        <button v-if="revise && !plan.redo" :disabled="preparing" @click="preview(true)">重选已读原文</button>
      </div>
      <div v-if="slices.length > 1" class="slices" role="group" aria-label="本次发送范围">
        <button :aria-pressed="slice === -1" @click="pick(-1)">整段</button>
        <button v-for="(part, i) in slices" :key="part.from" :aria-pressed="i === slice" @click="pick(i)">
          第 {{ i + 1 }} 节
        </button>
      </div>
      <small class="estimate">
        <span>{{ plan.length.toLocaleString() }} 字符<template v-if="plan.more"> · 另有 {{ (plan.available - plan.length).toLocaleString() }} 字符未选</template></span>
        <span>预计输入 {{ plan.input.toLocaleString() }}</span>
        <span>最多输出 {{ plan.output.toLocaleString() }} tokens</span>
      </small>
      <p v-if="plan.question">{{ plan.question }}</p>
      <p v-else>{{ label }}{{ plan.delta ? ' · 一次最多整理 6 条要点' : ' · 只保存逐字核对的原句' }}</p>
      <small v-if="revise && !plan.redo">含上次未通过核对的原文，可逐段取消。</small>
      <details v-if="plan.cards?.length || plan.excluded.length">
        <summary>
          附上已确认名册 · {{ plan.cards.length }} 人 · 约 {{ plan.rosterCost }} tokens<InkIcon
            name="caret-down"
          />
        </summary>
        <small>只发下列姓名、称呼和身份。移除时会一并略去有同名的条目。</small>
        <div class="row" v-for="card in plan.cards" :key="card.id">
          <details class="spacer">
            <summary>
              {{ [card.name, ...card.aliases, card.identity].filter(Boolean).join(' · ')
              }}<InkIcon name="caret-down" />
            </summary>
            <small>本机依据 · 不随名册发送</small>
            <blockquote v-for="(source, i) in card.sources" :key="i">{{ source.quote }}</blockquote>
          </details>
          <button :disabled="preparing" @click="omit([...plan.excluded, card.name])">
            移除
          </button>
        </div>
        <button
          v-if="plan.cards.length > 1"
          :disabled="preparing"
          @click="omit([...plan.excluded, ...plan.cards.map((c) => c.name)])"
        >
          本次不附名册
        </button>
        <button v-if="plan.excluded.length" :disabled="preparing" @click="omit([])">
          恢复名册
        </button>
      </details>
      <StudySources :base="shown" :selected="plan.sources" :revise="revise" @select="select" />
      <p v-if="limit" role="status">{{ limit }}</p>
      <div class="buttons send-plan">
        <details class="destination">
          <summary aria-label="查看模型和发送地址">
            <strong>{{ model.model }}</strong>
            <small>{{ model.personal.baseUrl }}</small>
          </summary>
        </details>
        <button @click="back">取消</button>
        <button class="action" :disabled="preparing || !!limit" @click="send">确认发送</button>
      </div>
    </template>
    <form v-else-if="setting" @submit.prevent="authorize">
      <h3>{{ modelLabel(model) }}</h3>
      <small class="to">{{ model.personal.baseUrl }}</small>
      <p>
        仅本书。连续读完一章时，自动整理一次新读的内容，最多 5,000 字符。跳读、重读和手动略过的段落不会自动发送。
      </p>
      <label v-if="worldMode(model) !== 'quotes'"
        ><input type="checkbox" v-model="roster" />附已确认姓名、别名与身份（约 300 tokens 内）</label
      >
      <label
        >每日最多几章<input type="number" inputmode="numeric" v-model.number="chapters" required min="1"
      /></label>
      <label
        >每日 tokens 上限<input type="number" inputmode="numeric" v-model.number="tokens" required min="1"
      /></label>
      <small>按估算预留额度，实际以接口回执为准。用量未知、退出账号或关闭页面后暂停。</small>
      <button class="action">同意并开启</button>
    </form>
    <template v-else-if="study.state">
      <template v-if="study.busy">
        <div class="row">
          <span class="spacer">{{ study.busy === 'auto' ? '随读更新中…' : '正在核对原句…' }}</span
          ><button @click="study.stop">停止</button>
        </div>
      </template>
      <div v-else-if="study.state.pending" class="row">
        <small class="spacer">已有请求，结果未知</small><button @click="resume">核对记录</button>
      </div>
      <div v-else-if="ask && reply" class="row">
        <small class="spacer">{{ reply.question }}</small>
        <button class="again" @click="askAgain">再问</button>
      </div>
      <template v-else>
        <button class="model" @click="choosing = true">
          <span>{{ modelLabel(model) || '选择模型' }}</span
          ><small>{{ model?.provider || '个人 API' }}</small
          ><InkIcon name="caret-right" />
        </button>
        <button v-if="!ask && model" class="mode" @click="configure">
          {{ label }}<span>{{ modeAction }}</span
          ><InkIcon name="caret-right" />
        </button>
        <template v-if="ask">
          <textarea
            ref="input"
            v-model="question"
            rows="2"
            maxlength="300"
            aria-label="想问的问题"
            placeholder="哪两个人说的不是同一件事？"
            spellcheck="false"
          />
        </template>
        <div class="ranges" role="radiogroup" aria-label="原文范围">
          <label v-for="name in ask ? ['本章', '近三章已读', '已读中找'] : ['本章', '近三章已读']" :key="name">
            <input type="radio" v-model="range" :value="name" /><span>{{ name }}</span>
          </label>
        </div>
        <div class="buttons">
          <small>{{ range === '已读中找' ? '先在本机找原句' : '可选取部分原文' }}</small>
          <button class="action" :disabled="preparing || (ask && !question.trim())" @click="preview()">
            {{ ask ? '预览提问' : complete ? '更新至当前章' : '更新到这里' }}
          </button>
        </div>
        <button v-if="issue === '已整理过这些片段'" @click="preview(true)">重新整理</button>
        <div class="subtle-line" v-if="!ask">
          <button
            :aria-checked="!!study.consent"
            role="switch"
            @click="study.consent ? study.authorize() : model ? (setting = true) : (choosing = true)"
          >
            随读自动更新<span>{{ study.consent ? '已开启' : '已关闭' }}</span
            ><InkIcon name="caret-right" />
          </button>
        </div>
      </template>
      <small v-if="!receipt && !study.busy"
        >{{ scope?.title }} · 确认后才发送所选原文。</small
      >
      <template v-if="reply?.answer && ask">
        <p class="answer" :class="{ clamp: long && !expanded }">{{ reply.answer }}</p>
        <button v-if="long" class="expand" :aria-expanded="expanded" @click="expanded = !expanded">
          {{ expanded ? '收起回答' : '展开回答' }}<InkIcon :name="expanded ? 'caret-up' : 'caret-down'" />
        </button>
      </template>
      <template v-if="lines.length">
        <div class="row" v-if="cast">
          <h3 class="spacer">{{ caption }}</h3>
          <button class="again" @click="list = !list">{{ list ? '看人物' : '看原句' }}</button>
        </div>
        <h3 v-else>{{ caption }}</h3>
        <RelationGraph
          v-if="cast && !list"
          ref="graph"
          :memory="view"
          compact
          direct
          mentions
          :graph="cast"
          :chapters="data.chapters"
          @pick="readPerson"
          @origin="(_chapter, _offset, link) => showLine(link.source)"
        />
        <SourceLines
          v-else-if="ask"
          :lines="lines"
          :sequence="sequence"
          :compact="!!reply?.local && lines.length > 1"
          :active="active"
          :plain="options.pure"
          @read="showLine"
        />
        <template v-else>
          <button v-if="notes.length > count" @click="count += 6">查看更早的纪事</button>
          <template v-for="line in lines" :key="line.id">
            <p v-if="line.note">{{ line.note }}</p>
            <SourceLines :lines="[line]" :active="active" :plain="options.pure" @read="showLine" />
          </template>
        </template>
      </template>
      <details v-if="receipt">
        <summary>
          {{ receipt.auto ? '随读' : '最近一次' }} · {{ receipt.model }} ·
          {{ receipt.total == null ? '用量未知' : receipt.total + ' tokens' }}<InkIcon name="caret-down" />
        </summary>
        <small
          >{{ receipt.failed ? '未全部通过核对 · ' : '' }}{{ receipt.length }} 字符 · 输入 {{ receipt.usage?.inputTokens ?? '未知' }} · 输出
          {{ receipt.usage?.outputTokens ?? '未知' }}</small
        >
        <small v-if="receipt.changes != null">
          通过 {{ receipt.changes }} 条<template v-if="receipt.remaining"> · 另有 {{ receipt.remaining }} 字符未选</template>
        </small>
      </details>
    </template>
  </div>
</template>
<style scoped>
:global(.world-leaf .sheet.stretch:not(.tall):has(.study.illustrated)) {
  height: clamp(62dvh, 570px, 78dvh);
}
:global(.world-leaf .sheet.stretch:has(.send-plan)) {
  min-height: min(480px, 78dvh);
}
:global(.world-leaf .book-world:has(.send-plan)) {
  height: 100%;
  padding-bottom: 0;
}
.study :deep(.chart.two-nodes) {
  height: clamp(128px, 19dvh, 178px);
}
.study {
  overflow-wrap: anywhere;
  padding-bottom: var(--safe-bottom);
}
.study h3 {
  font: 690 19px/1.5 var(--book-type);
  margin: 12px 0 5px;
}
.study small {
  line-height: 1.7;
  font-size: 13px;
}
.study p {
  margin: 7px 0 13px;
  font-size: 15px;
  line-height: 1.75;
}
.study .answer,
blockquote {
  font: 16px/1.9 var(--book-type);
  white-space: pre-wrap;
  margin: 12px 0;
}
.study textarea {
  min-height: 80px;
  width: 100%;
  padding: 12px 0;
  resize: none;
  background: transparent;
  font: 16px/1.75 var(--font-interface);
  color: inherit;
}
.model,
label,
.subtle-line button,
.buttons,
summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  padding: 0;
}
.model,
.subtle-line button,
summary {
  width: 100%;
  justify-content: flex-start;
  font-size: 14px;
}
.model span,
.model small {
  white-space: nowrap;
  max-width: 55%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.model small,
.subtle-line span,
summary svg {
  margin-left: auto;
}
.model,
.subtle-line {
  border-bottom: 1px solid var(--hairline-soft);
}
.subtle-line span,
label,
.study summary {
  color: var(--text-secondary);
  font-size: 13px;
}
.study svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.buttons {
  justify-content: space-between;
  margin: 8px 0;
}
.source-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.source-heading button {
  min-height: 44px;
  padding: 0;
  font-size: 14px;
  flex: none;
}
.estimate {
  display: flex;
  gap: 0 12px;
  flex-wrap: wrap;
}
.slices {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scrollbar-width: none;
}
.slices button {
  flex: none;
  min-height: 44px;
  padding: 0 4px;
  font-size: 14px;
  color: var(--text-secondary);
  border-bottom: 2px solid transparent;
}
.slices button[aria-pressed=true] {
  color: var(--text-primary);
  font-weight: 600;
  border-color: currentColor;
}
.send-plan {
  position: sticky;
  bottom: 0;
  border-top: 1px solid var(--hairline-soft);
  background: var(--surface-workbench);
  padding: 9px 0 max(9px, var(--safe-bottom));
  margin-top: auto;
  margin-bottom: 0;
}
.study:has(.send-plan) {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  padding-bottom: 0;
}
.send-plan button { flex-shrink: 0; padding-inline: 4px; }
.send-plan button.action { padding-inline: 14px; }
.destination { flex: 1; min-width: 0; }
.study .destination summary { display: block; cursor: pointer; min-height: 42px; padding: 2px 0; }
.destination summary::-webkit-details-marker { display: none; }
.destination[open] :is(strong, small) { white-space: normal; overflow-wrap: anywhere; }
.destination strong, .destination small {
  font: 13px/1.5 var(--font-interface);
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.destination strong { font-weight: 600; }
.destination small { font-size: 12px; }
.ranges {
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 12px;
  background: var(--paper-fold);
  margin-top: 10px;
}
.ranges label { flex: 1; position: relative; min-height: 44px; cursor: pointer; }
.ranges input[type=radio] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  margin: 0;
}
.ranges span {
  text-align: center;
  width: 100%;
  padding: 9px 0;
  font-size: 14px;
  border-radius: 10px;
  transition: background-color var(--ink-press);
}
.ranges input:checked + span {
  background: var(--surface-workbench);
  color: var(--text-primary);
  box-shadow: 0 1px 5px rgb(0 0 0 / 7%);
  font-weight: 600;
}
.ranges input:focus-visible + span { outline: 1px solid currentColor; }
.study .action {
  font-size: 14px;
  min-height: 44px;
}
.again {
  flex: none;
  font-size: 14px;
}
.answer.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.study .expand {
  padding: 0;
  margin: -12px 0 -5px;
  color: var(--text-secondary);
  font-size: 13px;
  gap: 6px;
}
summary {
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker {
  display: none;
}
.study .mode {
  display: flex;
  min-height: 44px;
  font-size: 13px;
  padding: 0;
  gap: 6px;
  width: 100%;
  color: var(--text-secondary);
}
.mode span {
  margin-left: auto;
}
.study form input[type='number'] {
  margin-left: auto;
  width: 36%;
  min-width: 80px;
  text-align: right;
}
.study form button {
  width: 100%;
  margin-top: 12px;
}
.to {
  user-select: text;
  margin: 8px 0 16px;
}
</style>
