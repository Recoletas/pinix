<script setup>
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch } from 'vue'
import { showConfirmDialog } from 'vant'
import { bookWorld } from '../../services/reading/bookWorld'
import { readingScenes } from '../../services/reading/readingScenes'
import { readNotes, visibleNotes } from '../../services/reading/studyEvidence'
import { decideChange } from '../../services/reading/worldRecords'
import WorldChanges from './WorldChanges.vue'
import { deviceShelf } from '../../services/reading/deviceBooks'
import { options } from '../shell/runtime/theme'
import { graphView } from '../world/public/worldView'
import Sheet from '../shell/ui/Sheet.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import ClueTrail from './ClueTrail.vue'
import { useClueTrail } from './useClueTrail'
import ReadingMap from './ReadingMap.vue'
import ReadingScenes from './ReadingScenes.vue'
import SourceLines from './public/SourceLines.vue'
import RelationGraph from '../world/public/LazyRelationGraph'
const StudyPanel = defineAsyncComponent(() => import('./StudyPanel.vue'))
const props = defineProps({
  study: Object,
  book: Object,
  text: Object,
  show: Boolean,
  word: String,
  end: Number,
  remember: Function,
})
const emit = defineEmits(['close', 'closed', 'source', 'saved'])
const roles = { person: '人物', place: '地点', concept: '原词' }
const section = ref('')
const assistant = ref()
const term = ref(props.word || '')
const input = ref(term.value)
const second = ref(null)
const peer = ref('')
const selectedLine = ref('')
const pages = ref([0, 0])
const field = ref()
const through = ref(props.end)
const data = shallowRef()
const graph = ref()
const geography = ref()
const changes = ref()
const issue = ref('')
const loading = ref(false)
const saving = ref(false)
const batch = ref('')
const last = computed(() => {
  const receipt = props.study.state?.receipts.at(-1)
  if (receipt?.end === through.value && receipt.remaining && receipt.changes != null) return receipt
  return null
})
const pane = ref('线索')
const scenes = computed(() => data.value && readingScenes(data.value))
const mode = computed(() => !term.value && scenes.value?.modes.includes(pane.value) ? pane.value : '线索')
function showBatch(id) {
  pane.value = '线索'
  open()
  batch.value = id
}
async function editRow(id, mode, value) {
  if (saving.value) return
  const at = through.value
  saving.value = true
  try {
    const revision = data.value.world.revision
    let stale = false
    await props.study.update((state) => {
      stale = revision !== state.world?.revision
      if (!stale) decideChange(state, id, at, mode, value)
    })
    if (stale) {
      issue.value = '线索有变化，已刷新，请重新核对。'
      return
    }
    if (section.value === '整理线索') open()
  } catch (e) {
    issue.value = e.message
  } finally {
    saving.value = false
  }
}
const earlier = computed(() => through.value < props.end)
const selected = computed(() => data.value?.names.get(term.value))
const title = computed(() => section.value || (peer.value ? '原句对读' : term.value || props.book.title))
const chosen = computed(() => data.value?.choices.get(term.value))
const aliases = computed(() => [...data.value.choices.values()].filter((c) => c.as === term.value))
const comparison = computed(() =>
  [term.value, peer.value].flatMap((name, i) => {
    const entry = data.value.names.get(name)
    if (!entry.count) return []
    const hits = [...entry.trail.values()].flatMap(({ first, last }) =>
      first === last ? [first] : [first, last],
    )
    const index = pages.value[i] % hits.length
    const hit = hits[index]
    return [{ ...hit, size: hits.length, index, slot: i, id: name + '/' + hit.offset }]
  }),
)
const graphFirst = computed(() => !options.pure && data.value?.plan.primary === '关系')
const latest = shallowRef()
const excerpt = computed(
  () =>
    latest.value ||
    (!graphFirst.value && data.value?.objects.find((o) => o.count > 1 && o.kind !== 'concept')?.first),
)
watch([data, () => props.study.state], async ([world, state], _, cleanup) => {
  latest.value = null
  if (!world || !state) return
  const row = visibleNotes(state.notes, through.value, world).at(-1)
  if (!row) return
  let current = true
  cleanup(() => {
    current = false
  })
  try {
    const [entry] = await readNotes(props.text, world.chapters, [row])
    if (current) latest.value = entry
  } catch (e) {
    if (current) issue.value = e.message
  }
})
const content = ref()
const { memory, follow, reset, back: stepBack } = useClueTrail(content, term, section, loading, open)

// Only a visible, verified edge can open a new result. Seed the same view
// memory the reader uses, so picking another person still takes precedence.
const view = computed(() => {
  const memory = graphView()
  const graph = data.value?.graph
  if (batch.value && graph) {
    for (const { a, b, evidence } of graph.edges) {
      const page = evidence.findIndex((e) => e.change?.startsWith(batch.value + '/'))
      if (page < 0) continue
      memory.selectLine({ a, b, page }, evidence[page].a)
      memory.change = evidence[page].change
      break
    }
  }
  return memory
})
watch(
  [
    through,
    term,
    () => props.book.ranges,
    () => props.book.clues,
    peer,
    () => props.study.state?.owner,
    () => props.study.state?.world?.revision,
  ],
  async (values, old, clean) => {
    const same = [0, 2, 3, 4, 5, 6].every((i) => values[i] === old[i])
    if (same && data.value && !data.value.term && (!term.value || (selected.value && !data.value.limited))) return
    const task = new AbortController()
    clean(() => task.abort())
    const refresh = data.value && [0, 1, 2, 3, 4, 5].every((i) => values[i] === old[i])
    loading.value = !refresh
    issue.value = ''
    if (!refresh) data.value = null
    try {
      const result = await bookWorld(
        props.text,
        props.book,
        through.value,
        term.value,
        task.signal,
        peer.value,
        props.study.state,
      )
      if (!task.signal.aborted) data.value = result
    } catch (e) {
      if (!task.signal.aborted) {
        data.value = null
        issue.value = e.message
      }
    } finally {
      if (!task.signal.aborted) loading.value = false
    }
  },
  { immediate: true },
)

function open(word = '', compare = '', restore) {
  reset(restore)
  section.value = ''
  term.value = input.value = word
  peer.value = compare
  pages.value = [0, 0]
  selectedLine.value = ''
  second.value = null
}
function search() {
  const first = input.value.trim()
  const other = second.value?.trim()
  if (first) open(first, other && other !== first ? other : '')
}
function page(name) {
  section.value = name
  if (name === '查已读原文') {
    second.value = peer.value || (term.value ? '' : null)
    nextTick(() => field.value?.focus())
  }
}
function rewind(end) {
  through.value = end
  batch.value = ''
  open()
}
function showSource(hit) {
  selectedLine.value = hit.id
  const span = data.value.spans.find(([a, b]) => a <= hit.offset && hit.offset < b)
  emit('source', { ...hit, span })
}
function showPair(_, offset, evidence) {
  showSource({ offset, end: evidence.end })
}
function back() {
  if (assistant.value?.back()) return
  if (geography.value?.back()) return
  if (graph.value?.back()) return
  if (section.value) section.value = ''
  else if (term.value) {
    if (!stepBack()) open()
  }
  else if (earlier.value) rewind(props.end)
  else emit('close')
}
async function markRead() {
  const ok = await showConfirmDialog({
    title: '已经读过前面的内容？',
    message: '把开头至此处的原文加入本机线索，包括跳过的段落。不会上传原文。',
    confirmButtonText: '标为已读',
  }).then(
    () => true,
    () => false,
  )
  if (!ok) return
  await props.remember(0, through.value)
  section.value = ''
}
async function decide(kind, as = '', name = term.value) {
  if (saving.value) return
  const revealed = through.value
  const old = data.value.choices.get(name)
  if (!kind && old?.id) return editRow(old.id, 'split')
  const hit = selected.value?.last
  const other = data.value.names.get(as)?.last
  const choice = {
    name,
    owner: props.study.state?.owner,
    as,
    kind: kind || 'auto',
    revealed,
    start: old?.start ?? hit.offset,
    end: old?.end ?? hit.end,
    ...(other && { peer: [other.offset, other.end] }),
  }
  saving.value = true
  try {
    const saved = await deviceShelf.change(
      props.book.id,
      (book) => {
        const clues = (book.clues || []).filter((c) => c.owner !== choice.owner || c.name !== name || c.revealed !== revealed)
        clues.push(choice)
        return { clues }
      },
      props.book.version,
    )
    emit('saved', saved)
    open(kind === 'hidden' || !kind ? '' : as || name)
  } catch (e) {
    issue.value = e.message
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <Sheet
    class="world-leaf"
    :show="show"
    :title="assistant?.title || title"
    stretch
    :go-back="back"
    @close="$emit('close')"
    @closed="$emit('closed')"
  >
    <template #leading>
      <button v-if="section || term || earlier" aria-label="返回线索" @click="back">
        <InkIcon name="caret-left" />
      </button>
    </template>
    <template #heading>
      <template v-if="!section">
        <button v-if="!peer && selected?.count" aria-label="整理线索" @click="page('整理线索')">
          <InkIcon name="dots-three" />
        </button>
        <button v-else aria-label="查已读原文" @click="page('查已读原文')">
          <InkIcon name="magnifying-glass" />
        </button>
      </template>
    </template>
    <section ref="content" class="book-world">
      <p v-if="issue" role="alert">{{ issue }}</p>
      <form v-if="section === '查已读原文'" @submit.prevent="search">
        <div class="row">
          <input
            type="search"
            ref="field"
            v-model="input"
            maxlength="120"
            placeholder="查人名、地点或原词"
            aria-label="已读中查找"
          />
          <button aria-label="查找线索" :disabled="!input.trim()"><InkIcon name="magnifying-glass" /></button>
        </div>
        <div v-if="second !== null" class="row">
          <input type="search" v-model="second" maxlength="120" aria-label="对照词" placeholder="对照词" />
          <button type="button" aria-label="移除对照词" @click="second = null">
            <InkIcon name="minus" />
          </button>
        </div>
        <button v-else type="button" class="quiet" @click="second = ''">
          <InkIcon name="plus" />添加对照词
        </button>
      </form>
      <p v-if="loading" class="muted" role="status">正在整理已读片段…</p>
      <template v-if="data">
        <StudyPanel
          v-if="section === '问书' || section === '整理世界'"
          ref="assistant"
          :study="study"
          :book="book"
          :data="data"
          :text="text"
          :through="through"
          :focus="term"
          :ask="section === '问书'"
          :earlier="!!last?.earlier"
          @source="showSource"
          @updated="showBatch"
        />
        <div v-else-if="section === '查看范围'" class="actions">
          <button v-if="earlier" @click="rewind(end)"><InkIcon name="arrow-u-up-left" />返回停读处</button>
          <button
            v-if="through && (data.spans.length !== 1 || data.spans[0][0] || data.spans[0][1] !== through)"
            @click="markRead"
          >
            <InkIcon name="checks" />标记从开头读到这里
          </button>
          <small>本机已读 · 只显示读过的片段</small>
          <button v-for="c in data.chapters.slice().reverse()" :key="c.id" @click="rewind(c.end)">
            <span class="spacer">{{ c.title }}</span
            ><small>回看到这里</small>
          </button>
          <button v-for="c in data.world.removed" :key="c.id" @click="editRow(c.id, 'reset')">
            恢复{{ c.edit.mode === 'split' ? '称呼建议' : '记录' }} · {{ c.subject }} {{ c.action }}
            {{ c.object }}
          </button>
          <button v-for="c in data.hidden" :key="c.name" @click="decide('', '', c.name)">
            恢复「{{ c.name }}」
          </button>
        </div>
        <div v-else-if="section === '整理线索'" class="actions">
          <h3>{{ term }}</h3>
          <button @click="page('查已读原文')">对读另一个词<InkIcon name="magnifying-glass" /></button>
          <button v-if="chosen" @click="decide('')">
            {{ chosen.as ? '与「' + chosen.as + '」分开' : '恢复自动识别' }}
          </button>
          <button v-for="c in aliases" :key="c.name" @click="decide('', '', c.name)">
            与「{{ c.name }}」分开
          </button>
          <button v-for="(label, key) in roles" :key="key" @click="decide(key)">
            <span class="spacer">记为{{ label }}</span
            ><InkIcon v-if="chosen?.kind === key" name="check" />
          </button>
          <button v-if="data.objects.length > 1 && !selected?.homonym && !chosen?.as && !aliases.length" @click="page('合并称呼')">
            合并称呼<InkIcon name="caret-right" />
          </button>
          <button @click="decide('hidden')"><InkIcon name="eye-slash" />隐藏此词</button>
        </div>
        <div v-else-if="section === '合并称呼'" class="actions">
          <small>「{{ term }}」和哪个称呼指向同一个人或地方？</small>
          <button
            v-for="o in data.objects.filter((o) => o !== selected && !o.homonym)"
            :key="o.id"
            @click="decide(o.kind, o.name)"
          >
            {{ o.name }}
          </button>
        </div>
        <template v-else-if="!section">
          <div class="range-row">
            <button class="range" aria-label="查看范围" @click="page('查看范围')">
              <InkIcon name="lock-key" /><span
                >{{ earlier ? '回看' : '已读' }} · {{ data.chapters.at(-1)?.title || '本机'
                }}{{ word && !earlier ? ' · 至选词处' : '' }}</span
              >
              <InkIcon name="caret-down" />
            </button>
            <div v-if="data.spans.length && !peer" class="study-tools">
              <button class="study-link" @click="page('问书')"><InkIcon name="chat-text" />问书</button>
              <button v-if="!term" class="study-link" @click="page('整理世界')">
                {{ study.busy ? '整理中…' : '整理世界' }}
              </button>
            </div>
          </div>
          <nav v-if="!term && scenes.modes.length > 1" class="views" aria-label="本书世界">
            <button v-for="name in scenes.modes" :key="name" :aria-pressed="mode === name" @click="pane = name">
              {{ name }}
            </button>
          </nav>
          <p v-if="!peer && study.warning && batch" class="muted">{{ study.warning }}</p>
          <button v-if="!term && mode === '线索' && last && !study.busy" class="more-lines" @click="page('整理世界')">
            <small>上次有 {{ last.remaining.toLocaleString() }} 字符未选</small>
            继续整理<InkIcon name="caret-right" />
          </button>
          <WorldChanges
            v-if="!peer && mode === '线索'"
            ref="changes"
            :data="data"
            :batch="batch"
            :term="term"
            :disabled="saving"
            @edit="editRow"
            @source="showSource"
            @pick="follow"
          />
          <template v-if="peer">
            <SourceLines
              :lines="comparison"
              :active="selectedLine"
              :plain="options.pure"
              @read="showSource"
              @next="pages[comparison[$event].slot]++"
            />
            <p v-for="name in [term, peer].filter((n) => !data.names.get(n).count)" :key="name" class="quiet">
              已读片段里还没找到「{{ name }}」。
            </p>
          </template>
          <template v-else-if="term">
            <button v-if="selected?.homonym" class="duplicate" @click="showSource(selected.homonym)">
              文中有重名，按原词查看<InkIcon name="arrow-up-right" />
            </button>
            <p v-else-if="chosen?.as && chosen.as === selected?.id" class="muted">已并入「{{ chosen.as }}」</p>
            <ReadingMap v-if="!options.pure && data.sites.has(selected?.id)" ref="geography" :key="term" :sites="data.sites"
              :term="selected.id" :memory="memory" @source="showSource" @pick="follow" />
            <ClueTrail
              v-if="selected?.count"
              :key="term"
              :entry="selected"
              :data="data"
              :memory="memory"
              :plain="options.pure"
              @pick="follow"
              @source="showSource"
              @range="rewind"
            />
            <p v-else class="quiet">已读片段里还没找到「{{ term }}」。</p>
          </template>
          <ReadingScenes v-else-if="mode !== '线索'" ref="geography" :data="data" :scenes="scenes" :mode="mode" :memory="memory"
            @source="showSource" @pick="follow" />
          <template v-else>
            <RelationGraph
              v-if="graphFirst"
              :key="view.change"
              ref="graph"
              compact
              direct
              mentions
              :graph="data.graph"
              :quoted="changes?.quoted"
              :initial="data.plan.actor.id"
              :memory="view"
              :chapters="data.chapters"
              @pick="follow"
              @origin="showPair"
            />
            <button v-if="excerpt && !data.world.records.length" class="recent" @click="showSource(excerpt)">
              <small
                >{{ latest ? 'AI 选句' : excerpt.word }} · {{ excerpt.title }}<InkIcon name="arrow-up-right"
              /></small>
              {{ excerpt.before }}{{ excerpt.word }}{{ excerpt.after }}
            </button>
            <h3 v-if="data.spans.length && scenes.modes.length === 1" class="subtitle">书中线索</h3>
            <button v-for="o in data.objects" :key="o.id" class="clue" @click="follow(o.id)">
              <span>{{ roles[o.kind] }}</span
              ><strong
                >{{ o.name
                }}<small v-if="o.homonym" class="identity">重名</small><small v-else-if="o.identity" class="identity"
                  >{{ o.identity.confirmed ? '' : '建议 · ' }}{{ o.identity.object }}</small
                ></strong
              ><small>{{ o.count }} 次</small><InkIcon name="caret-right" />
            </button>
            <p v-if="!data.objects.length" class="quiet">
              {{
                data.spans.length
                  ? '长按正文选中人名、地点或一句话，就能查到它在前文出现的地方。'
                  : '读过的片段会在这里留下线索。也可以从正文长按选词。'
              }}
            </p>
            <button v-if="!data.spans.length && through" @click="markRead">标记从开头读到这里</button>
          </template>
        </template>
      </template>
    </section>
  </Sheet>
</template>
<style scoped>
:global(.world-leaf .sheet.stretch:not(.tall,.dragging):has(.deltas,.views,.passages,.bearings)) {
  min-height: min(78dvh, 680px);
}
.duplicate {
  font-size: 14px;
  gap: 6px;
  padding: 0;
  color: var(--text-secondary);
}
.duplicate svg { width: 16px; height: 16px }
:global(.world-leaf .sheet header h2) {
  font: 710 21px/1.4 var(--book-type);
}
:global(.world-leaf .sheet header button:first-child) {
  margin-left: -10px;
}
.book-world :deep(.chart.compact:not(.two-nodes)) {
  height: clamp(202px, min(62vw, 29dvh), 270px);
}
.book-world :deep(.detail p) {
  font: 460 16px/1.85 var(--prose);
  text-wrap: pretty;
}
.book-world {
  padding-bottom: var(--safe-bottom);
  overflow-wrap: anywhere;
}
.book-world:has(> .assistant-models.editing) {
  height: 100%;
  display: flex;
  flex-direction: column;
}
form input {
  flex: 1;
  min-width: 0;
  caret-color: var(--text-primary);
}
form input:focus-visible {
  outline: 1px solid var(--text-muted);
  outline-offset: -1px;
}
form input::-webkit-search-cancel-button {
  filter: grayscale(1);
}
form .quiet {
  font: 14px var(--font-interface);
  color: var(--text-secondary);
  gap: 6px;
}
form .row + .row {
  margin-top: 8px;
}
.range-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.study-link {
  flex: none;
  gap: 5px;
  font-size: 14px;
  padding: 0;
}
.study-link svg {
  width: 17px;
  height: 17px;
}
.more-lines { width: 100%; padding: 0; gap: 5px; font-size: 14px; }
.more-lines small { flex: 1; text-align: left; color: var(--text-secondary); font-size: 13px; }
.more-lines svg { width: 16px; }
.study-tools, .views { display: flex; align-items: center; flex: none; gap: 16px; }
.views {
  gap: clamp(12px, 5vw, 24px);
  border-bottom: 1px solid var(--hairline-soft);
  margin-bottom: 10px;
}
.views button {
  min-width: 44px;
  padding: 0;
  font: 560 16px/1.4 var(--font-interface);
  color: var(--text-secondary);
  border-bottom: 2px solid transparent;
}
.views button[aria-pressed=true] { color: var(--text-primary); font-weight: 680; border-color: currentColor; }
.book-world .range {
  display: flex;
  min-width: 0;
  max-width: 100%;
  gap: 6px;
  margin: 0;
  padding: 0;
  font-size: 13px;
  color: var(--text-secondary);
}
.range span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.range svg,
.clue svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.subtitle {
  font: 710 19px/1.4 var(--book-type);
  margin: 14px 0 6px;
}
.recent {
  display: block;
  padding: 13px 0;
  width: 100%;
  text-align: left;
  font: 460 17px/1.75 var(--prose);
  text-wrap: pretty;
  border-bottom: 1px solid var(--hairline-soft);
}
.recent small {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--text-secondary);
  margin-bottom: 4px;
  font: 13px/2 var(--font-interface);
}
.recent svg {
  width: 17px;
  height: 17px;
}
.clue {
  display: flex;
  gap: 12px;
  padding: 0;
  border-bottom: 1px solid var(--hairline-soft);
  width: 100%;
  min-height: 56px;
  color: var(--text-secondary);
  font-size: 13px;
}
.clue strong {
  flex: 1;
  font: 670 18px/1.5 var(--book-type);
  color: var(--text-primary);
  text-align: left;
}
.identity {
  display: block;
  font: 13px/1.5 var(--font-interface);
  color: var(--text-secondary);
}
.clue small {
  font-variant-numeric: tabular-nums;
}
.book-world p.quiet {
  margin: 20px 0;
  font: 440 17px/1.9 var(--book-type);
}
</style>
