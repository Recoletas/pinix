<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { useRoute } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { observe } from './public/readingStudy'
import { applyTheme, options } from '../shell/runtime/theme'
import { back, notice } from '../shell/runtime/navigation'
import { useAssistantBack } from '../shell/runtime/usePageViewport'
import { chapterAt, deviceShelf, percent, readDeviceBook, reindex } from '../../services/reading/deviceBooks'
import { atOffset, encodings } from '../../services/reading/textIndex'
import { useBookWindow } from './useBookWindow'
import { useReadingSpans, visibleSpan } from './useReadingSpans'
import { useReadingStudy } from './useReadingStudy'
import { markNames, tappedName, showSource, clearNames } from './readingMarks'
import BookNavigation from './BookNavigation.vue'
import ReadingType from './public/ReadingType.vue'
import Sheet from '../shell/ui/Sheet.vue'

const ReadingNote = defineAsyncComponent(() => import('./ReadingNote.vue'))
const BookWorld = defineAsyncComponent(() => import('./BookWorld.vue'))
useAssistantBack(() => Boolean(panel.value || tools.value || world.value))
const route = useRoute(),
  id = route.params.book
const info = shallowRef(),
  text = shallowRef(),
  problem = ref('')
const { plane, rows, position, chapter, jump, save, reflow, scroll, selection, peeking, loading } =
  useBookWindow(info, text, problem)
const tools = ref(false),
  panel = ref(''),
  query = ref(''),
  previous = ref(null),
  seek = ref(null)
const selected = shallowRef(),
  note = shallowRef(),
  encoding = ref(''),
  indexing = ref(false)
const world = shallowRef()
const proof = shallowRef()
let fromWorld = Boolean(window.history.state?.bookWorld)
let toolEnd
watch(
  tools,
  (on) => {
    if (on) toolEnd = visibleSpan(plane.value)?.[1]
  },
  { flush: 'sync' }
)
const displayed = computed(() => {
  if (!proof.value) return rows.value
  const [start, end] = proof.value.span
  return rows.value
    .filter((p) => p.offset < end && p.offset + p.line.length >= start)
    .map((p) => ({
      ...p,
      offset: Math.max(p.offset, start),
      line: p.line.slice(Math.max(0, start - p.offset), end - p.offset),
    }))
})
const study = reactive(useReadingStudy(info, text))
const reading = useReadingSpans(
  plane,
  info,
  () =>
    Boolean(
      !info.value ||
      panel.value ||
      tools.value ||
      selected.value ||
      peeking.value ||
      loading.value ||
      indexing.value
    ),
  problem,
  study.advance
)
const prefs = reactive({
  face: options.face,
  font: options.font,
  leading: options.leading,
  theme: '',
  headings: true,
  nameHints:options.nameHints,
})
const offset = computed(() => position.value?.offset || 0)
const progress = computed(() => percent(seek.value ?? offset.value, text.value?.length || 1))
const bookmarked = computed(() => info.value?.marks.some((m) => m.offset === offset.value))
const segmented = computed(() => prefs.headings && text.value?.chapters.length > 0)
const chapterIndex = computed(() => (text.value ? atOffset(text.value.chapters, offset.value) : -1))
const seekTitle = computed(
  () => segmented.value && chapterAt(text.value.chapters, seek.value ?? offset.value)?.title
)
const titles = { find: '书内查找', chapters: '目录', marks: '书签', type: '本书排版', note: '记想法' }
const controller = new AbortController()
const dark = window.matchMedia('(prefers-color-scheme: dark)')
function theme() {
  applyTheme(prefs.theme || options.theme)
}

async function patch(changes) {
  try {
    await deviceShelf.change(id, changes, info.value.version)
    info.value = { ...info.value, ...changes }
    return true
  } catch (e) {
    problem.value = e.message
    return false
  }
}
function close() {
  if (!indexing.value) {
    panel.value = ''
    tools.value = false
    encoding.value = text.value?.encoding
  }
}
function choose(name) {
  query.value = ''
  panel.value = name
}
async function go(to, returning = false, visit = 'chapter') {
  if (to == null) return
  reading.reset()
  const preview = panel.value === 'find'
  world.value = null
  close()
  previous.value = returning ? null : (previous.value ?? offset.value)
  tools.value = false
  seek.value = null
  await jump(to, preview)
  if (!returning && visit === 'chapter' && !preview) reading.dwell()
}
async function showWorld(picked = selected.value) {
  const end = picked?.end ?? (tools.value ? toolEnd : visibleSpan(plane.value)?.[1]) ?? offset.value
  const word = picked?.quote.length <= 120 && !picked.quote.includes('\n') ? picked.quote : ''
  tools.value = false
  selected.value = null
  panel.value = 'world'
  window.getSelection()?.removeAllRanges()
  if (word && !peeking.value && picked.offset != null && end - picked.offset === word.length)
    await reading.remember(picked.offset, end)
  await reading.flush()
  if (panel.value === 'world') world.value = { word, end, resume: offset.value, peeking: peeking.value }
}
function closeWorld() {
  close()
  if (fromWorld) back('/worlds')
}
function onScroll() {
  if (!proof.value) scroll()
  reading.settle()
}
function closedWorld() {
  if (proof.value || !plane.value) return
  world.value = null
  const span = visibleSpan(plane.value)
  if (
    !options.pure &&
    span &&
    !peeking.value &&
    info.value.ranges?.some(([a, b]) => a <= span[0] && span[1] <= b)
  )
    markNames(plane.value, span, info.value)
}
async function source(hit) {
  proof.value = hit
  clearNames()
  panel.value = ''
  await jump(hit.offset, true)
  showSource(plane.value, proof.value)
}
async function restore() {
  if (!world.value) return
  showSource(null)
  proof.value = null
  await jump(world.value.resume, world.value.peeking)
  panel.value = 'world'
}
async function readHere() {
  showSource(null)
  fromWorld = false
  previous.value = world.value = proof.value = null
  await go(offset.value, true)
  reading.dwell()
}
async function mark(item) {
  if (!item) return
  const items = info.value.marks
  const remove = items.some((m) => m.offset === item.offset)
  const marks = remove
    ? items.filter((m) => m.offset !== item.offset)
    : [...items, item].sort((a, b) => a.offset - b.offset)
  if (await patch({ marks })) notice(remove ? '已移除书签' : '已添加书签')
}
function rememberSelection() {
  if (panel.value || proof.value) return
  selected.value = selection()
}
function annotate() {
  const target = selected.value?.offset ?? offset.value
  note.value = {
    origin: {
      id,
      title: info.value.title,
      offset: target,
      encoding: text.value.encoding,
      chapter: segmented.value ? chapterAt(text.value.chapters, target)?.title || '' : '',
    },
    selected: selected.value?.quote || '',
  }
  selected.value = null
  window.getSelection()?.removeAllRanges()
  choose('note')
}
function tap(event) {
  if (selection() || selected.value || proof.value) return
  const name = !tools.value && tappedName(event)
  if (name) return showWorld(name)
  tools.value = !tools.value
}
async function changeEncoding() {
  if (indexing.value || encoding.value === text.value.encoding) return
  indexing.value = true
  try {
    await Promise.all([save(), reading.flush()])
    const { marks } = info.value
    const next = await reindex(info.value, encoding.value, [position.value, ...marks], controller.signal)
    if (next.mapped.some((m) => !m) || next.reading.ranges.length !== (info.value.ranges?.length || 0)) {
      const ok = await showConfirmDialog({
        title: '有些位置无法确认',
        message: '无法核对原文的已读片段、线索和书签将移除。停读位置匹配失败时会回到开头。仍要切换吗？',
        confirmButtonText: '切换编码',
        cancelButtonText: '保留原样',
      }).then(
        () => true,
        () => false
      )
      if (!ok) return
    }
    const [resume, ...rest] = next.mapped
    const changes = { marks: rest.filter(Boolean), position: resume }
    await next.save(changes)
    info.value = { ...info.value, ...changes, ...next.reading, length: next.text.length }
    text.value = next.text
    previous.value = null
    panel.value = ''
    await jump(resume?.offset || 0)
  } catch (e) {
    if (!controller.signal.aborted) notice(e.message)
  } finally {
    indexing.value = false
  }
}
function exit() {
  tools.value = false
  back('/shelf')
}
function systemBack(e) {
  if (panel.value || e.defaultPrevented) return
  e.preventDefault()
  if (tools.value) tools.value = false
  else if (proof.value) void restore()
  else exit()
}
onMounted(async () => {
  window.addEventListener('pinax:mobile-back', systemBack)
  document.addEventListener('selectionchange', rememberSelection)
  dark.addEventListener('change', theme)
  try {
    const opened = await readDeviceBook(id)
    if (controller.signal.aborted) return
    Object.assign(prefs, opened.info.prefs)
    info.value = opened.info
    text.value = opened.text
    encoding.value = text.value.encoding
    theme()
    const origin = window.history.state?.readingJump
    const resume = info.value.position?.offset ?? 0
    const aim = origin?.offset
    const located =
      origin?.id === id &&
      Number.isSafeInteger(aim) &&
      aim >= 0 &&
      aim < text.value.length &&
      origin.encoding === text.value.encoding
    if (origin) {
      window.history.replaceState({ ...window.history.state, readingJump: null }, '')
      if (located) previous.value = resume
      else notice('本书编码或位置有变化，已回到停读处。')
    }
    await jump(located ? aim : resume, located)
    if (controller.signal.aborted) return
    if (fromWorld) {
      window.history.replaceState({ ...window.history.state, bookWorld: null }, '')
      await showWorld()
    } else if (!located) {
      if (opened.info.generatedBy && opened.info.ranges?.length) observe({ reopened: 1 })
      reading.dwell()
    }
  } catch (e) {
    problem.value = e.message
  }
})
watch(prefs, () => {
  theme()
  void reflow()
  if (panel.value === 'type') void patch({ prefs: { ...prefs } })
})
onBeforeUnmount(() => {
  controller.abort()
  window.removeEventListener('pinax:mobile-back', systemBack)
  document.removeEventListener('selectionchange', rememberSelection)
  dark.removeEventListener('change', theme)
  applyTheme()
})
</script>
<template>
  <main class="reader game-page device-reader" :class="{hinted:prefs.nameHints}">
    <header v-if="tools || problem" class="bar">
      <button aria-label="返回" @click="exit"><InkIcon name="caret-left" /></button>
      <button v-if="segmented" class="book-title spacer" aria-label="打开目录" @click="choose('chapters')">
        {{ info.title }}
      </button>
      <span v-else class="book-title spacer">{{ info?.title }}</span>
      <button
        v-if="info"
        :aria-label="bookmarked ? '移除当前书签' : '添加书签'"
        :aria-pressed="bookmarked"
        @click="mark(position)"
      >
        <InkIcon name="bookmark-fill" v-if="bookmarked" /><InkIcon name="bookmark" v-else />
      </button>
    </header>
    <p role="alert" class="section" v-if="problem">{{ problem }}</p>
    <article
      class="prose-reading-plane"
      :class="{ story: info?.generatedBy }"
      :data-face="prefs.face"
      ref="plane"
      tabindex="0"
      aria-label="本机书籍正文"
      :style="{
        '--experience-prose-size': prefs.font + 'px',
        '--experience-leading': prefs.leading,
        '--archive-ink': 'var(--text-primary)',
      }"
      @scroll.passive="onScroll"
      @wheel.passive="reading.dwell"
      @touchmove.passive="reading.dwell"
      @keydown.down.up.page-down.page-up="reading.dwell"
      @scrollend="save"
      @click="tap"
      @keydown.enter.self="tap"
    >
      <p
        v-for="p in displayed"
        :key="p.offset"
        :data-offset="p.offset"
        :data-heading="p.heading || undefined"
        class="prose"
        :class="{
          heading: prefs.headings && p.heading,
          literal: p.continued || /^\s/u.test(p.line),
          continuation: p.continued,
        }"
      >
        {{ p.line }}
      </p>
    </article>
    <footer v-if="info" class="reading-controls">
      <div v-if="tools && !selected" class="track">
        <button
          v-if="segmented"
          aria-label="上一章"
          :disabled="chapterIndex < 0 || chapter?.offset === 0"
          @click="go(text.chapters[chapterIndex - 1]?.offset ?? 0)"
        >
          <InkIcon name="caret-left" />
        </button>
        <input
          type="range"
          min="0"
          :max="text.length - 1"
          :value="seek ?? offset"
          aria-label="阅读进度"
          @input="seek = Number($event.target.value)"
          @change="go(Number($event.target.value), false, 'seek')"
        />
        <small>{{ progress }}%</small>
        <button
          v-if="segmented"
          aria-label="下一章"
          :disabled="!text.chapters[chapterIndex + 1]"
          @click="go(text.chapters[chapterIndex + 1]?.offset)"
        >
          <InkIcon name="caret-right" />
        </button>
        <span v-if="seek != null && seekTitle" class="seek-title">{{ seekTitle }}</span>
      </div>
      <div v-if="tools && !selected" class="row icons">
        <button v-if="segmented" @click="choose('chapters')"><InkIcon name="list" />目录</button>
        <button @click="choose('marks')"><InkIcon name="bookmark" />书签</button>
        <button @click="showWorld()"><InkIcon name="compass" />世界</button>
        <button @click="choose('find')"><InkIcon name="magnifying-glass" />查找</button>
        <button @click="choose('type')"><InkIcon name="text-aa" />排版</button>
        <button @click="annotate"><InkIcon name="note-pencil" />想法</button>
      </div>
      <div v-else-if="selected" class="row">
        <button class="link" @pointerdown.prevent @click="showWorld()">
          <InkIcon name="compass" />查看线索
        </button>
        <button class="link" @pointerdown.prevent @click="annotate">
          <InkIcon name="note-pencil" />记想法
        </button>
      </div>
      <div v-else-if="proof" class="row">
        <button class="link" @click="restore"><InkIcon name="arrow-u-up-left" />回到线索</button>
        <button class="link" @click="readHere">从这里读<InkIcon name="arrow-right" /></button>
      </div>
      <div v-else class="row">
        <button v-if="previous != null" class="link" @click="go(previous, true)">
          <InkIcon name="arrow-u-up-left" />回到原处
        </button>
        <button v-if="peeking" @click="readHere">从这里读</button>
        <button aria-label="阅读工具" :class="{ 'open-tools': previous == null }" @click="tools = true">
          <span v-if="previous == null" class="address">{{
            segmented && chapter ? chapter.title : info.title
          }}</span>
          <InkIcon name="bookmark-fill" v-if="bookmarked" class="marked" />
          <span>{{ progress }}%</span>
        </button>
      </div>
    </footer>
  </main>
  <BookWorld
    v-if="world"
    :show="panel === 'world'"
    :book="info"
    :text="text"
    :word="world.word"
    :end="world.end"
    :remember="reading.remember"
    :study="study"
    @saved="info = { ...info, ...$event }"
    @source="source"
    @close="closeWorld"
    @closed="closedWorld"
  />
  <Sheet
    :title="titles[panel]"
    :show="!!panel && panel !== 'world'"
    :stretch="panel === 'chapters' || panel === 'find'"
    @close="close"
  >
    <form v-if="panel === 'type'" class="stack" @submit.prevent="changeEncoding">
      <ReadingType v-model:face="prefs.face" v-model:font="prefs.font" v-model:leading="prefs.leading" />
      <div class="row">
        <span>背景</span>
        <button
          type="button"
          v-for="[key, name] in [
            ['', '跟随应用'],
            ['light', '浅色'],
            ['dark', '深色'],
          ]"
          :key="key"
          :aria-pressed="prefs.theme === key"
          @click="prefs.theme = key"
        >
          {{ name }}
        </button>
      </div>
      <label v-if="!options.pure" class="row">提示人名<input type="checkbox" v-model="prefs.nameHints" /></label>
      <label v-if="text.chapters.length" class="row"
        >按章节阅读<input type="checkbox" v-model="prefs.headings"
      /></label>
      <label class="row book-encoding"
        >编码<select aria-label="本书编码" v-model="encoding" :disabled="indexing">
          <option v-for="type in encodings" :key="type" :value="type">{{ type.toUpperCase() }}</option>
        </select></label
      >
      <button v-if="encoding !== text.encoding" :disabled="indexing" class="action">
        {{ indexing ? '正在整理目录…' : '重新读取' }}
      </button>
    </form>
    <ReadingNote v-else-if="panel === 'note'" v-bind="note" @saved="close" />
    <BookNavigation
      v-else-if="panel && panel !== 'world'"
      :book="info"
      :chapter="chapter"
      :mode="panel"
      :text="text"
      :segmented="segmented"
      :query="query"
      @query="query = $event"
      @go="go"
      @mark="mark"
    />
  </Sheet>
</template>
<style scoped>
::highlight(pinix-source) {
  background-color: color-mix(in srgb, var(--text-primary) 15%, transparent);
  text-decoration: underline;
}
.hinted ::highlight(pinix-person) {
  text-decoration: underline dotted color-mix(in srgb, var(--text-secondary) 45%, transparent);
}
.book-encoding {
  white-space: nowrap;
}
.book-encoding select {
  width: auto;
  min-width: 150px;
}
.device-reader {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  width: min(var(--page), 100%);
  height: 100dvh;
  margin: 0 auto;
  padding: 0 env(safe-area-inset-right) var(--safe-bottom) env(safe-area-inset-left);
  background: var(--surface-workbench);
}
.device-reader .bar,
.reading-controls {
  flex: none;
  color: var(--text-secondary);
  font-size: 13px;
}
.open-tools {
  width: 100%;
  font-variant-numeric: tabular-nums;
  min-width: 0;
}
.address {
  flex: 1;
  text-align: left;
}
.reading-controls .marked {
  width: 15px;
  margin-inline: 5px;
  color: var(--accent);
}
.book-title,
.address {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.book-title {
  text-align: left;
}
span.book-title {
  padding-inline: 12px;
}
.device-reader .prose-reading-plane {
  overflow: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
  min-height: 0;
  flex: 1;
  padding-block: 12px 18vh;
  outline: 0;
}
.device-reader .prose-reading-plane:first-child {
  margin-top: var(--safe-top);
}
.device-reader .story p.prose {
  margin: 0 0 0.65em;
}
.device-reader .story p.prose[data-offset='0'] {
  font: 700 1.28em/1.45 var(--book-type) !important;
  margin: 8px 0 5px;
  text-indent: 0;
  text-align: start;
}
.device-reader .story p.prose[data-offset='0'] + p {
  font: 12px/1.5 var(--font-interface) !important;
  text-indent: 0;
  text-align: start;
  color: var(--text-secondary);
  margin: 0 0 18px;
}
.device-reader .prose-reading-plane p.prose {
  user-select: text;
  touch-action: pan-y pinch-zoom;
  min-height: 1.3em;
}
.device-reader .prose-reading-plane p.prose.literal,
.device-reader .prose-reading-plane p.prose.heading {
  text-indent: 0;
}
.device-reader .prose-reading-plane p.prose.heading {
  font-size: 1.26em !important;
  font-weight: 650;
  text-align: start;
  line-height: 1.55;
  margin-block: 1.35em 0.9em;
}
.device-reader .prose-reading-plane p.prose.heading:first-child {
  margin-top: 0.35em;
}
.device-reader .prose:has(+ .continuation) {
  margin-bottom: 0;
}
.device-reader .prose-reading-plane .prose.continuation {
  margin-top: 0;
}
.reading-controls {
  padding-inline: calc(var(--gutter) - 6px);
  font-size: 12px;
}
.track {
  display: flex;
  position: relative;
  align-items: center;
  gap: 8px;
}
.track input {
  min-width: 0;
  flex: 1;
  accent-color: var(--accent);
  height: 44px;
}
.track small {
  font-variant-numeric: tabular-nums;
}
.seek-title {
  position: absolute;
  bottom: 100%;
  margin-inline: auto;
  padding: 5px 12px;
  background: var(--surface-workbench);
}
.icons {
  gap: 0 !important;
  margin-inline: -4px;
  padding-bottom: 6px;
}
.icons button {
  padding: 0;
  min-width: 44px;
  flex-direction: column;
  font-size: 12px;
  gap: 2px;
}
.reading-controls .link {
  font-size: 14px;
}
@media (max-height: 480px) {
  .icons button {
    flex-direction: row;
  }
}
</style>
