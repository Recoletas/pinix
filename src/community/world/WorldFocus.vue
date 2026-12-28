<script setup>
import { computed, ref, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { passageLink, sourceLabel } from './worldScene'
import { useWorldFocus } from './useWorldFocus'
import { evidenceFrom } from '../../services/community/worldGraph'
import { temporary } from '../shell/runtime/scope'
import InkIcon from '../shell/ui/InkIcon.vue'
import AtlasInset from './AtlasInset.vue'
import SceneGallery from './SceneGallery.vue'
import WorldComic from './WorldComic.vue'
import RelationGraph from './public/LazyRelationGraph'
const props = defineProps({
  book: Object,
  archive: Object,
  memory: Object,
  graph: Object,
  plan: Object,
  guide: Object,
  moment: Object,
})
const emit = defineEmits(['pick', 'map', 'chart', 'gallery'])
const router = useRouter()
const atlas = ref(),
  gallery = ref(),
  strips = ref(),
  chart = ref()
function ready() {
  if (!home.seen) atlas.value.reveal(place.value.id)
  home.seen = true
}
const { reset, region, home, mode, pinned, pin, graphKey, actor, remember, choose, back } =
  useWorldFocus(props)
const place = computed(() => props.plan.pins.find((p) => p.id === home.ids.地图) || props.plan.place)
const event = computed(
  () => props.guide.timeline.find((e) => e.entry.id === home.ids.纪事)?.entry || props.plan.event
)
const entry = computed(() =>
  mode.value === '地图' ? place.value : mode.value === '纪事' ? event.value : null
)
const rows = computed(() => {
  if (mode.value === '地图') return [place.value]
  if (mode.value !== '纪事') return []
  const timeline = props.guide.timeline
  const at = timeline.findIndex((row) => row.entry.id === event.value.id)
  const first = Math.max(0, Math.min(at - 2, timeline.length - 5))
  return timeline.slice(first, first + 5).map((row) => row.entry)
})
const context = computed(() => props.plan.context(entry.value))
const source = computed(() => {
  if (!entry.value) return
  const chapter = props.moment?.chapter
  const line = entry.value.passages?.find((p) => p.chapter === chapter?.id && p.quote)
  return line ? { ...line, chapter } : props.guide.source(entry.value)
})
const point = computed(
  () => source.value && passageLink(props.book, source.value.chapter.id, source.value.paragraph)
)
const label = computed(() => {
  const { chapter, paragraph } = source.value
  if (chapter.title === entry.value.name)
    return Number.isInteger(paragraph) ? '第 ' + (paragraph + 1) + ' 段' : '本章'
  return sourceLabel(chapter, paragraph) || '原文'
})
const icons = { person: 'user', place: 'map-pin', event: 'clock', concept: 'book-open' }
const more = { 地图: '展开地图', 关系: '展开关系图', 纪事: '查看事件档案', 画页: '展开图册' }
function expand() {
  if (mode.value === '地图') emit('map', place.value.id)
  else if (mode.value === '关系') {
    chart.value?.keepSelection()
    emit('chart', actor())
  } else if (mode.value === '画页') emit('gallery')
  else emit('pick', event.value)
}
function selectPlace(id) {
  if (props.plan.pins.some((p) => p.id === id)) home.ids.地图 = id
  else follow(id)
}
function follow(id) {
  const o = props.plan.byId.get(id)
  if (o.kind === 'event') choose('纪事', id)
  else if (props.plan.actors.includes(o)) {
    const link = evidenceFrom(props.graph, id, entry.value, source.value?.chapter.id)
    choose('关系', id)
    props.memory.graph.selectLine(link)
  } else if (props.plan.pins.includes(o)) {
    if (mode.value === '地图') {
      home.ids.地图 = id
      atlas.value?.reveal(id)
    } else {
      home.seen = false
      choose('地图', id)
    }
  } else emit('pick', o)
}
function origin(chapter, paragraph) {
  router.push(passageLink(props.book, chapter, paragraph))
}
function fromFrame(item, frame) {
  follow(item.id)
  if (mode.value !== '画页') home.trail.at(-1).frame = frame
}
function unwind() {
  if (atlas.value?.closeList() || strips.value?.back() || gallery.value?.back()) return true
  const frame = home.trail.at(-1)?.frame
  if (!back()) return false
  if (frame) nextTick(() => strips.value?.open(null, frame))
  return true
}
defineExpose({
  reset,
  back: unwind,
})
</script>

<template>
  <section class="composition" ref="region">
    <div class="switcher" role="group" aria-label="世界视图">
      <template v-if="plan.modes.length > 1">
        <button
          v-for="label in plan.modes"
          :key="label"
          :aria-pressed="mode === label"
          :aria-label="label === '关系' ? '人物关系' : label"
          class="view"
          @click="choose(label)"
        >
          {{ label }}
        </button>
      </template>
      <h3 v-else>{{ mode === '关系' ? '人物关系' : mode }}</h3>
      <span class="spacer" />
      <button
        v-if="plan.modes.length > 1 && !temporary"
        class="tool"
        :aria-pressed="pinned"
        :aria-label="pinned ? '取消固定，恢复自动选择' : '固定' + mode + '为本书首页视图'"
        @click="pin"
      >
        <InkIcon :name="pinned ? 'push-pin-fill' : 'push-pin'" />
      </button>
      <button class="tool" :aria-label="more[mode]" @click="expand"><InkIcon name="corners-out" /></button>
    </div>
    <AtlasInset
      v-if="mode === '地图'"
      class="panorama"
      ref="atlas"
      :archive="archive"
      :memory="memory.map"
      :drawing="book.version + '/' + archive.map.split('/')[0]"
      :focus="place.id"
      @ready="ready"
      @select="selectPlace"
      @expand="expand"
    />
    <RelationGraph
      v-else-if="mode === '关系'"
      ref="chart"
      :key="graphKey"
      compact
      direct
      :graph="graph"
      :memory="memory.graph"
      :initial="plan.actor.id"
      :chapter="moment?.chapter?.id"
      :chapters="book.chapters"
      @focus="remember"
      @pick="$emit('pick', plan.byId.get($event))"
      @origin="origin"
    />
    <template v-else-if="mode === '画页'">
      <SceneGallery
        ref="gallery"
        :book="book"
        :archive="archive"
        :filter="home.ids.画页"
        :featured="plan.picture?.placement || moment?.picture?.placement || ''"
        @origin="origin"
        @pick="follow"
        @map="follow"
        @comic="strips.open($event)"
      />
      <WorldComic v-if="archive.comic" ref="strips" :comic="archive.comic" :archive="archive"
        :memory="memory" @origin="origin" @pick="fromFrame" />
    </template>
    <section
      v-if="rows.length"
      :class="{ timeline: rows.length > 1 }"
      :aria-label="mode === '地图' ? '地点详情' : '事件顺序'"
    >
      <article v-for="row in rows" :key="row.id" :class="{ current: row.id === entry.id }">
        <button v-if="row.id !== entry.id" class="when" @click="home.ids.纪事 = row.id">
          {{ row.name }}
          <small>{{ guide.source(row)?.chapter.title }}</small>
        </button>
        <div v-else class="caption" aria-live="polite">
          <div class="heading">
            <button class="name" @click="$emit('pick', entry)">
              {{ entry.name }}<InkIcon name="caret-right" />
            </button>
            <router-link v-if="point" :to="point" class="source">
              <span>{{ label }}</span
              ><InkIcon name="arrow-up-right" />
            </router-link>
          </div>
          <p :key="entry.id">{{ source?.quote || entry.text }}</p>
          <div class="nearby" v-if="context.related.length || context.illustrated">
            <button v-for="o in context.related" :key="o.id" @click="follow(o.id)">
              <InkIcon :name="icons[o.kind]" />{{ o.name }}
            </button>
            <button v-if="context.illustrated" @click="choose('画页', entry.id)">
              <InkIcon name="images" />相关插图
            </button>
          </div>
        </div>
      </article>
    </section>
  </section>
</template>

<style scoped>
.composition {
  padding-block: 3px 12px;
  border-top: 1px solid var(--hairline-soft);
}
.switcher,
.heading,
.nearby,
.source {
  display: flex;
  align-items: center;
}
.switcher {
  min-height: 52px;
  margin-inline: -7px -10px;
}
.switcher h3 {
  margin: 0 0 0 7px;
  font: 700 19px/1.4 var(--book-type);
}
.switcher button {
  padding: 0;
  color: var(--text-secondary);
}
.view {
  flex: 0 1 clamp(44px, 12.8vw, 60px);
  font-size: 15px;
}
.view[aria-pressed='true'] {
  font-weight: 700;
  color: var(--text-primary);
}
.view:first-child {
  margin-left: -2px;
}
.tool svg {
  width: 20px;
  height: 20px;
}
.tool[aria-pressed='true'] {
  color: var(--text-primary);
}
.caption {
  padding-top: 6px;
}
.heading {
  justify-content: space-between;
  gap: 8px;
}
.caption button {
  padding: 0;
  white-space: normal;
}
.caption svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.name {
  font: 700 21px/1.45 var(--book-type);
  text-align: left;
  gap: 3px;
  text-wrap: balance;
  flex: 0 0 auto;
  max-width: 66%;
}
.source,
.nearby button {
  font-size: 13px;
  color: var(--text-secondary);
}
.source {
  gap: 4px;
  min-height: 44px;
  max-width: 52%;
}
.source span {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.caption p {
  font: 16px/1.85 var(--prose);
  line-break: strict;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.nearby {
  flex-wrap: wrap;
  gap: 0 16px;
  margin-top: 4px;
}
.nearby button {
  gap: 5px;
  flex: none;
  font-size: 14px;
  max-width: 100%;
}
.nearby svg {
  width: 16px;
  height: 16px;
}
.timeline article {
  position: relative;
  padding-left: 25px;
}
.timeline article::before,
.timeline article::after {
  content: '';
  position: absolute;
  left: 6px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--border);
}
.timeline article:first-child::before {
  top: 22px;
}
.timeline article:last-child::before {
  height: 22px;
}
.timeline article::after {
  left: 3px;
  top: 19px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  box-shadow: 0 0 0 4px var(--surface-workbench);
}
.timeline .current::after {
  background: var(--text-primary);
}
.timeline .caption {
  padding: 0 0 8px;
}
.when {
  width: 100%;
  justify-content: space-between;
  text-align: left;
  padding: 0;
  font-size: 15px;
  color: var(--text-secondary);
}
.when small {
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  max-width: 46%;
}
@media (prefers-reduced-motion: no-preference) {
  .caption p {
    animation: appear 180ms var(--ease-paper);
  }
  @keyframes appear {
    from {
      opacity: 0.55;
      transform: translateY(3px);
    }
  }
}
</style>
