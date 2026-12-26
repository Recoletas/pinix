<script setup>
import { computed, defineAsyncComponent, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { roles } from '../../../community/content.mjs'
import { imageUrl } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import Sheet from '../shell/ui/Sheet.vue'
import ComicStrips from '../reading/public/ComicStrips.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import { passageLink } from './worldScene'
import WorldDirectory from './WorldDirectory.vue'
import WorldRecord from './WorldRecord.vue'
import SceneGallery from './SceneGallery.vue'
import SceneMap from './SceneMap.vue'
import { worldGraph } from '../../services/community/worldGraph'
const RelationGraph = defineAsyncComponent(() => import('./public/RelationGraph.vue'))

const props = defineProps({
  book: Object,
  archive: Object,
  moment: Object,
  memory: Object,
  initial: String,
  sourceParagraph: Number,
  embedded: Boolean,
  directory: Boolean,
})
const emit = defineEmits(['origin', 'home'])
const router = useRouter()
const lookup = ref(false),
  term = ref('')
const root = ref(),
  guide = ref(),
  graphView = ref(),
  atlas = ref(),
  album = ref()
const path = ref(props.memory.path?.slice() || [])
const input = ref()
const tab = ref(props.memory?.tab || '此刻')
const selection = ref(props.memory.selection ?? props.initial ?? '')
const galleryFilter = ref(props.memory?.filter || '')
const comicPanel = ref('')
const comic = computed(() => !options.pure && props.archive.comic)
const frames = computed(() => (comic.value?.panels || []).map((p) => ({ ...p, url: imageUrl(p.url) })))
const frame = computed(() => frames.value.find((p) => p.id === comicPanel.value))
function readPage(entry) {
  comicPanel.value = (frames.value.find((p) => p.links.includes(entry)) || frames.value[0])?.id || ''
}
function sourceLine(id) {
  const panel = frames.value.find((p) => p.id === id)
  comicPanel.value = ''
  if (panel) origin(comic.value.chapter, panel.paragraph)
}
watch(comic, () => {
  comicPanel.value = ''
})
const placeId = ref(props.memory?.place || '')
const objects = computed(() => props.archive.objects)
const byId = (id) => objects.value.find((o) => o.id === id)
const entry = computed(() => byId(selection.value))
const places = computed(() => objects.value.filter((o) => o.kind === 'place'))
const priority = computed(() => {
  const passage = props.memory.source
  if (passage == null) return new Set(props.moment?.links.map((o) => o.id))
  return new Set(
    places.value
      .filter((o) => o.passages?.some((p) => p.chapter === props.archive.chapter && p.paragraph === passage))
      .map((o) => o.id),
  )
})
const graph = computed(() => !options.pure && worldGraph(props.archive))
const mapped = computed(() => !options.pure && !!props.archive.map)
const hasArt = computed(() => !options.pure && props.archive.pictures.length)
const tabs = computed(() =>
  [
    '此刻',
    graph.value && '关系',
    mapped.value ? '地图' : props.embedded && places.value.length && '地点',
    hasArt.value && '图册',
  ].filter(Boolean),
)
const current = computed(() => (tabs.value.includes(tab.value) ? tab.value : '此刻'))
const showingMap = computed(() => ['地图', '地点'].includes(current.value))
const listing = computed(() => current.value === '此刻' && (!entry.value || lookup.value))
const results = computed(() => {
  const key = term.value.trim().toLocaleLowerCase()
  const chapter = props.moment?.chapter?.id || props.archive.chapter
  const groups = new Map([['本章', []], ...Object.values(roles).map((label) => [label, []])])
  for (const o of objects.value) {
    if (key && ![o.name, ...o.aliases, o.text].some((s) => s?.toLocaleLowerCase().includes(key))) continue
    const line = o.passages?.find((p) => p.chapter === chapter && p.quote)
    const fact = chapter && props.archive.facts.find((f) => f.at === chapter && f.subject === o.id)
    const here = chapter && (line || fact || o.at === chapter || props.moment?.links?.includes(o))
    const brief = o.kind === 'place' ? o.text : fact?.text || line?.quote || o.text
    groups.get(here ? '本章' : roles[o.kind])?.push({ id: o.id, name: o.name, brief })
  }
  return [...groups].filter(([, entries]) => entries.length)
})
const focus = computed(
  () =>
    places.value.find((o) => o.id === placeId.value) || props.moment?.links?.find((o) => o.kind === 'place'),
)
function origin(chapter, paragraph) {
  if (props.embedded) return emit('origin', chapter, paragraph)
  router.push(passageLink(props.book, chapter, paragraph))
}
const scroller = () => (props.embedded ? root.value?.closest('.scroll') : window)
function top(position) {
  nextTick(() => {
    if (!root.value) return
    if (position != null || props.embedded) scroller()?.scrollTo(0, position || 0)
    else if (root.value.getBoundingClientRect().top < 48) root.value.scrollIntoView({ block: 'start' })
  })
}
function state() {
  return {
    tab: current.value,
    selection: entry.value?.id || '',
    place: placeId.value,
    filter: galleryFilter.value,
  }
}
watch([tab, selection, placeId, galleryFilter], () => Object.assign(props.memory, state()))
onBeforeUnmount(() => {
  if (!props.embedded) {
    Object.assign(props.memory, state(), { path: path.value.filter((step) => !step.lookup).slice(-8) })
  }
})
function save(replace) {
  if (!replace)
    path.value.push({
      ...state(),
      lookup: lookup.value,
      top: props.embedded ? scroller()?.scrollTop : window.scrollY,
    })
  lookup.value = false
}
function pick(id) {
  const item = byId(id)
  if (!item) return
  save(current.value === '此刻' && entry.value && !lookup.value)
  selection.value = id
  tab.value = '此刻'
  if (item.kind === 'place') placeId.value = id
  top()
}
function fromHome(o) {
  if (mapped.value && Number.isFinite(o.x) && o.kind === 'place') showMap(o.id)
  else pick(o.id)
  path.value = [{ tab: '首页' }]
}
function fromCover(view, id) {
  if (view === 'map') showMap(id)
  if (view === 'chart') showGraph(id)
  if (view === 'gallery') gallery()
  path.value = [{ tab: '首页' }]
}
function showGraph(id) {
  if (!graph.value) return
  save(current.value === '关系')
  if (id) props.memory.graph.focus(id)
  tab.value = '关系'
  top()
}
function showMap(id) {
  if (!mapped.value && !props.embedded) return
  save(showingMap.value)
  tab.value = mapped.value ? '地图' : '地点'
  if (id) {
    placeId.value = id
    nextTick(() => atlas.value?.locate(id))
  }
  top()
}
function gallery(id = '') {
  save(current.value === '图册')
  galleryFilter.value = id
  tab.value = '图册'
  top()
}
function toggleLookup() {
  if (lookup.value) return back()
  lookup.value = true
  nextTick(() => input.value?.focus({ preventScroll: true }))
  top()
}
function resetDirectory() {
  lookup.value = false
  term.value = ''
  path.value = []
  selection.value = ''
  tab.value = '此刻'
  top()
}
function back() {
  if (comicPanel.value) {
    comicPanel.value = ''
    return true
  }
  if (lookup.value) {
    lookup.value = false
    term.value = ''
    return true
  }
  if (
    guide.value?.back() ||
    graphView.value?.back() ||
    album.value?.back() ||
    (showingMap.value && atlas.value?.back())
  )
    return true
  const previous = path.value.pop()
  if (previous?.tab === '首页') {
    tab.value = '此刻'
    selection.value = ''
    emit('home')
    return true
  }
  if (!previous && current.value === '此刻' && (!entry.value || entry.value.id === props.initial))
    return false
  tab.value = previous?.tab || '此刻'
  selection.value = previous?.selection || ''
  galleryFilter.value = previous?.filter || ''
  placeId.value = previous?.place || placeId.value
  lookup.value = !!previous?.lookup
  top(previous?.top)
  return true
}
defineExpose({
  back,
  fromHome,
  fromCover,
  pick,
  showMap,
  showGraph,
  gallery,
  toggleLookup,
  directory: resetDirectory,
  entry,
  listing,
  lookup,
})
</script>
<template>
  <section ref="root" class="world-scene">
    <nav v-if="!directory" :class="{ inline: !embedded }" class="scene-tabs" aria-label="档案视图">
      <template v-for="label in tabs" :key="label">
        <button
          v-if="label !== '此刻' || embedded"
          :aria-pressed="!lookup && label === current"
          @click="
            label === '此刻'
              ? resetDirectory()
              : label === '图册'
                ? gallery()
                : label === '关系'
                  ? showGraph(entry?.id)
                  : showMap()
          "
        >
          {{ label === '此刻' ? '档案' : label }}
        </button>
      </template>
      <button
        v-if="embedded"
        class="index"
        :aria-expanded="lookup"
        aria-label="查找人物、地点与事件"
        @click="toggleLookup"
      >
        <InkIcon name="x" v-if="lookup" /><InkIcon name="magnifying-glass" v-else />
      </button>
    </nav>
    <WorldDirectory
      v-if="directory && listing && !lookup"
      ref="guide"
      :book="book"
      :archive="archive"
      :graph="graph || undefined"
      :memory="memory"
      @map="showMap"
      @pick="pick"
      @chart="showGraph()"
      @gallery="gallery"
      @origin="origin"
      @comic="readPage"
    />
    <section v-else-if="lookup || listing" class="index-list">
      <div v-if="lookup" class="row">
        <label class="searchbox spacer"
          ><InkIcon name="magnifying-glass" /><input
            ref="input"
            v-model="term"
            type="search"
            placeholder="查找人物、地点、事件与设定"
            aria-label="查找作品资料"
        /></label>
        <button @click="back">取消</button>
      </div>
      <section v-for="[label, entries] of results" :key="label">
        <h3>{{ label }}</h3>
        <button v-for="o in entries" :key="o.id" @click="pick(o.id)">
          <span
            >{{ o.name }}<small v-if="o.brief">{{ o.brief }}</small></span
          >
          <InkIcon name="caret-right" />
        </button>
      </section>
      <p v-if="!results.length && lookup" class="muted">当前阅读范围内没有匹配资料。</p>
    </section>
    <template v-else>
      <button v-if="path.length || (!embedded && (entry || current !== '此刻'))" class="trail" @click="back">
        <InkIcon name="arrow-left" />{{
          path.at(-1)?.selection
            ? byId(path.at(-1).selection)?.name
            : path.at(-1)?.tab !== '此刻' && path.length
              ? path.at(-1).tab
              : '档案'
        }}
      </button>
      <WorldRecord
        v-if="current === '此刻' && entry"
        :key="entry.id"
        :book="book"
        :archive="archive"
        :entry="entry"
        @comic="readPage"
        :source-paragraph="sourceParagraph"
        @pick="pick"
        @gallery="gallery"
        @map="showMap"
        @origin="origin"
      >
        <button v-if="graph && graph.nearby.has(entry.id)" class="trail" @click="showGraph(entry.id)">
          查看关系图 <InkIcon name="arrow-right" />
        </button>
        <slot name="actions" :entry="entry" />
      </WorldRecord>
    </template>
    <RelationGraph
      v-if="!lookup && current === '关系'"
      ref="graphView"
      :graph="graph"
      :memory="memory.graph"
      :initial="initial"
      :chapters="book.chapters"
      @pick="pick"
      @origin="origin"
    />
    <SceneMap
      v-if="!lookup && showingMap"
      ref="atlas"
      :book="book"
      :archive="archive"
      :focus="focus?.id"
      @comic="readPage"
      :priority="priority"
      :memory="memory?.map"
      :source-paragraph="sourceParagraph"
      @place="placeId = $event"
      @pick="pick"
      @origin="origin"
      @gallery="gallery"
    />
    <SceneGallery
      v-if="!lookup && current === '图册'"
      ref="album"
      :book="book"
      :archive="archive"
      :filter="galleryFilter"
      @comic="readPage"
      @clear="galleryFilter = ''"
      @map="showMap"
      @pick="pick"
      @origin="origin"
    />
    <Sheet v-if="comic" :show="!!frame" :title="comic.title" expanded @close="comicPanel = ''">
      <ComicStrips :panels="frames" :selected="comicPanel" @pick="sourceLine" />
      <div class="row comic-credit">
        <small class="spacer">{{ comic.author }} · 两格</small>
        <button v-if="frame" class="link" @click="sourceLine(frame.id)">
          第 {{ frame.paragraph + 1 }} 段 <InkIcon name="arrow-right" />
        </button>
      </div>
    </Sheet>
  </section>
</template>
<style scoped>
.comic-credit {
  padding-top: 14px;
  margin-top: 18px;
  border-top: 1px solid var(--hairline-soft);
}
.scene-tabs {
  display: flex;
  gap: 14px;
  align-items: center;
  justify-content: flex-end;
}
.scene-tabs button,
.trail {
  color: var(--text-secondary);
  font-size: 14px;
  padding: 0;
  min-height: 48px;
}
.scene-tabs .index {
  margin-left: auto;
}
.scene-tabs [aria-pressed='true'] {
  font-weight: 650;
  color: var(--text-primary);
}
.index svg,
.trail svg,
.index-list svg {
  width: 16px;
  height: 16px;
}
.index-list {
  padding-top: 10px;
}
.inline {
  position: relative;
  z-index: 1;
  margin-left: auto;
  width: max-content;
}
.inline + .index-list {
  margin-top: -48px;
  padding-top: 0;
}
.inline + .index-list h3 {
  width: calc(100% - 135px);
  pointer-events: none;
}
.index-list h3 {
  display: flex;
  align-items: center;
  min-height: 48px;
  font-size: 14px;
  color: var(--text-secondary);
}
.index-list section + section {
  margin-top: 12px;
}
.index-list section button {
  width: 100%;
  padding: 12px 0;
  text-align: left;
  min-height: 50px;
  font-size: 16px;
  border-bottom: 1px solid var(--hairline-soft);
}
.index-list button span {
  flex: 1;
  min-width: 0;
}
.index-list button small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin-top: 3px;
}
.index-list section svg {
  color: var(--text-secondary);
}
</style>
