<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { neighbourhood } from '../../../services/community/worldGraph'
import { useWorldCamera } from '../worldCamera'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({
  graph: { type: Object, required: true },
  memory: Object,
  initial: String,
  chapters: Array,
  chapter: String,
  compact: Boolean,
  portraits: Boolean,
  direct: Boolean,
  mentions: Boolean,
  quoted: Number,
})
const emit = defineEmits(['pick', 'origin', 'focus'])
const sheet = ref()
const list = ref(false)
const centerId = ref(props.memory?.actor || props.initial)
const focus = computed(() =>
  props.graph.nearby.has(centerId.value) ? centerId.value : props.graph.nodes[0].id,
)
const { attach, frame, project, center, zoom, scale, max } = useWorldCamera()
// Persist just the two end points and evidence number in the current reading scope.
// A refresh produces new edge objects, even with the same edition and progress.
const selected = shallowRef(props.memory?.line)
const area = computed(() =>
  neighbourhood(props.graph, focus.value, props.direct, selected.value, props.portraits ? 4 : 7),
)
const matched = computed(() =>
  area.value.lines.find((edge) => edge.a === selected.value?.a && edge.b === selected.value.b),
)
function atChapter(edge) {
  return props.chapter ? edge.evidence.findIndex((e) => e.at === props.chapter) : -1
}
const line = computed(() => {
  if (matched.value) return matched.value
  const direct = area.value.lines.filter((e) => e.a === focus.value || e.b === focus.value)
  return direct.find((e) => atChapter(e) >= 0) || direct[0]
})
const page = computed(() =>
  matched.value?.evidence[selected.value?.page] ? selected.value.page : Math.max(0, atChapter(line.value)),
)
const evidence = (edge) => edge.evidence[edge === line.value ? page.value : 0]
const link = computed(() => line.value && evidence(line.value))
function chooseLine(edge, index = Math.max(0, atChapter(edge))) {
  const { a, b } = edge
  selected.value = { a, b, page: index }
  props.memory?.selectLine(selected.value, focus.value)
}
function follow(edge) {
  if (props.portraits && edge === line.value) chooseLine(edge, (page.value + 1) % edge.evidence.length)
  else chooseLine(edge)
}
const pairOnly = computed(
  () =>
    area.value.positions.size === 2 && link.value && !link.value.at && !link.value.text && !link.value.label,
)
const icon = { place: 'map-pin', event: 'clock', group: 'users-three', concept: 'book-open' }
const object = (id) => props.graph.byId.get(id)
function chapterName(id) {
  const index = props.chapters?.findIndex((c) => c.id === id) ?? -1
  if (index < 0) return ''
  return props.chapters[index].title?.match(/^第\s*[^章回节 ]+\s*[章回节]/u)?.[0] || `第${index + 1}章`
}
function legend(item) {
  if (item.kind === 'person') {
    if (item.homonym) return '重名'
    const role = item.identity
    if (role) return (role.confirmed ? '' : '建议 · ') + role.object
    if (!props.portraits) return ''
    const alias = item.aliases?.find((s) => s !== item.name)
    const detail = item.text?.split(/[，。；]/u, 1)[0]
    return alias || (detail?.length <= 6 ? detail : '')
  }
  if (item.kind === 'event') return chapterName(item.at) || '事件'
  return { place: '地点', concept: item.trail ? '原词' : '物件', group: '群体' }[item.kind]
}
const bounds = shallowRef()
const layout = computed(() => {
  if (!bounds.value && !frame.value) return
  const nodes = new Map()
  for (const [id, [u, v]] of area.value.positions) {
    const point = bounds.value ? { x: u * bounds.value.width, y: v * bounds.value.height } : project(u, v)
    nodes.set(id, { ...point, item: object(id) })
  }
  const lines = area.value.lines.map((e) => {
    const { directed, label, a: from, b: to } = evidence(e)
    const a = nodes.get(from),
      b = nodes.get(to)
    const dx = b.x - a.x,
      dy = b.y - a.y
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2
    const bend = props.direct ? 0.105 : 0
    return {
      edge: e,
      path: 'M' + a.x + ' ' + a.y + 'Q' + (x - dy * bend) + ' ' + (y + dx * bend) + ' ' + b.x + ' ' + b.y,
      directed,
      label,
      mention: evidence(e).mention,
      x: x - (dy * bend) / 2,
      y: y + (dx * bend) / 2,
      angle: Math.atan2(dy, dx),
      steep: Math.abs(dy) > Math.abs(dx) * 1.5,
    }
  })
  return { nodes: [...nodes.values()], lines }
})
function focusOn(id) {
  if (typeof id === 'symbol') return
  emit('focus', id)
  list.value = false
  selected.value = null
  const chart = sheet.value?.parentElement
  if (chart && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    chart.classList.add('moving')
    setTimeout(() => chart.classList.remove('moving'), 220)
  }
  centerId.value = id
  props.memory?.focus(id)
  if (!props.portraits) center()
}
function choose(node) {
  if (node.id === focus.value) emit('pick', node.id)
  else focusOn(node.id)
}
function describe(e) {
  const d = evidence(e)
  return [object(d.a).name, d.directed ? ' → ' : ' · ', object(d.b).name, d.label && '　' + d.label].join('')
}
function back() {
  if (!list.value) return false
  list.value = false
  return true
}
function keepSelection() {
  if (line.value) chooseLine(line.value, page.value)
}
defineExpose({ back, keepSelection })
// The in-page cast is a reading surface. Only the full chart owns pan and zoom.
let resize
onMounted(() => {
  if (!props.portraits) return attach(sheet.value, null, props.memory?.camera)
  resize = new ResizeObserver(([entry]) => {
    bounds.value = entry.contentRect
  })
  resize.observe(sheet.value)
})
onBeforeUnmount(() => resize?.disconnect())
</script>

<template>
  <section class="connections" aria-label="人物关系图">
    <div
      class="chart"
      :class="{ 'two-nodes': area.positions.size === 2, dense: area.positions.size > 3, compact, portraits }"
      :tabindex="portraits ? undefined : 0"
      :aria-label="portraits ? '点姓名换人物，点连线看出处' : '关系图，点选人物查看关联，双指缩放'"
    >
      <div class="paper" ref="sheet"></div>
      <template v-if="layout">
        <svg class="strings" fill="none" aria-hidden="true">
          <path
            v-for="({ path, edge, mention }, i) of layout.lines"
            :key="i"
            :d="path"
            :class="{ chosen: edge === line, mention, direct: edge.a === focus || edge.b === focus }"
          />
        </svg>
        <button
          v-for="({ x, y, edge, angle, steep, directed, label, mention }, i) of layout.lines"
          class="tie"
          :key="i"
          :aria-label="describe(edge)"
          :aria-pressed="edge === line"
          :style="{ left: x + 'px', top: y + 'px' }"
          @click="follow(edge)"
        >
          <span v-if="label && !mention && layout.nodes.length <= 3" :class="{ steep }">{{ label }}</span>
          <i v-if="directed" :style="{ transform: 'rotate(' + angle + 'rad)' }"></i>
        </button>
        <button
          v-for="{ item, x, y } of layout.nodes"
          :key="item.id"
          class="vertex"
          :class="[item.kind, { near: graph.nearby.get(focus).has(item.id), long: item.name.length > 4 }]"
          :disabled="item.kind === 'group'"
          :aria-label="item.name"
          :aria-pressed="item.id === focus"
          :style="{ left: x + 'px', top: y + 'px' }"
          @click="choose(item)"
        >
          <span class="nameplate">
            <small v-if="item.kind !== 'person'" class="kind"
              ><InkIcon :name="icon[item.kind]" />{{ legend(item) }}</small
            >
            <strong>{{ item.name }}</strong>
            <small v-if="item.kind === 'person' && (portraits || item.id === focus) && legend(item)">{{
              legend(item)
            }}</small>
          </span>
        </button>
      </template>
    </div>
    <div class="chart-tools" v-if="!compact">
      <button :aria-expanded="list" @click="list = !list"><InkIcon name="list" />图中档案</button>
      <span class="spacer"></span>
      <button aria-label="缩小关系图" :disabled="scale <= 1" @click="zoom(-1)">
        <InkIcon name="minus" />
      </button>
      <button aria-label="放大关系图" :disabled="scale >= max" @click="zoom(1)">
        <InkIcon name="plus" />
      </button>
      <button aria-label="复位关系图" @click="center()"><InkIcon name="corners-out" /></button>
    </div>
    <nav v-if="list" aria-label="图中档案">
      <button class="close" @click="list = false">图中档案 <InkIcon name="x" /></button>
      <button v-for="item in graph.nodes" :key="item.id" @click="focusOn(item.id)">
        {{ item.name }} <InkIcon name="caret-right" />
      </button>
    </nav>
    <div v-else-if="pairOnly && (!compact || direct)" class="detail" aria-live="polite">
      <div class="pairing">
        <button @click="$emit('pick', focus)">{{ object(focus).name }} <InkIcon name="caret-right" /></button>
      </div>
      <p>{{ object(focus).text }}</p>
    </div>
    <div v-else-if="portraits && link" class="detail evidence" aria-live="polite">
      <div class="pairing">
        <div v-if="line.evidence.length > 1" class="citations">
          <button
            v-for="(e, i) of line.evidence"
            :key="i"
            :aria-pressed="i === page"
            @click="chooseLine(line, i)"
          >
            {{ chapterName(e.at) || e.label || '关联'
            }}<span v-if="line.evidence.some((other, j) => j !== i && e.at === other.at)">· {{ i + 1 }}</span>
          </button>
        </div>
        <small v-else>{{ chapterName(link.at) }}</small>
        <button
          class="source"
          v-if="chapterName(link.at)"
          @click="$emit('origin', link.at, link.paragraph, link)"
        >
          {{ link.paragraph == null ? '本章' : '原句' }}<InkIcon name="arrow-up-right" />
        </button>
      </div>
      <p>{{ link.text || describe(line) }}</p>
    </div>
    <div v-else-if="link && !pairOnly" class="detail" aria-live="polite">
      <div class="pairing">
        <div class="parties">
          <span v-if="object(link.a).kind === 'group'">{{ object(link.a).name }}</span>
          <button v-else @click="$emit('pick', link.a)">{{ object(link.a).name }}</button>
          <small v-if="link.label" class="verb">{{ link.label }}</small>
          <InkIcon v-if="link.directed" name="arrow-right" />
          <span v-else-if="!link.label" class="rule"></span>
          <button @click="$emit('pick', link.b)">{{ object(link.b).name }}</button>
        </div>
        <button
          v-if="line.evidence.length > 1"
          aria-label="下一条关系"
          class="step"
          @click="chooseLine(line, (page + 1) % line.evidence.length)"
        >
          {{ page + 1 }}/{{ line.evidence.length }}<InkIcon name="caret-right" />
        </button>
        <button
          class="source"
          v-if="link.at && chapters?.some((c) => c.id === link.at)"
          @click="$emit('origin', link.at, link.paragraph, link)"
        >
          {{ link.paragraph == null ? '本章' : '原句' }}
          <InkIcon name="arrow-up-right" />
        </button>
      </div>
      <p v-if="(link.text || object(link.a).kind === 'group') && !(link.change && quoted === link.paragraph)">
        <small v-if="link.suggested" class="proposed">建议</small>{{ link.text || object(link.a).text }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.connections {
  position: relative;
}
.chart {
  --paper: var(--paper-fold);
  height: clamp(260px, 80vw, 360px);
  position: relative;
  overflow: hidden;
  isolation: isolate;
  background:
    radial-gradient(ellipse closest-side at 50% 42%, var(--surface-workbench), transparent 158%), var(--paper);
  border-radius: 11px;
  touch-action: none;
}
.chart.dense {
  min-height: clamp(274px, 74vw, 316px);
}
.chart.two-nodes {
  height: clamp(164px, 48vw, 240px);
}
.chart.compact:not(.two-nodes) {
  height: clamp(255px, 70vw, 294px);
}
.paper {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.chart svg.strings {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  stroke: var(--text-secondary);
  stroke-width: 1.1;
  stroke-opacity: 0.36;
}
.strings .direct {
  stroke-opacity: 0.64;
}
.strings .chosen {
  stroke-opacity: 0.82;
  stroke: var(--text-primary);
  stroke-width: 1.4;
}
.strings .mention {
  stroke-dasharray: 3 5;
  stroke-width: 1;
  stroke-linecap: round;
  stroke-opacity: 0.32;
}
.strings .mention.chosen {
  stroke-opacity: 0.64;
}
@media (prefers-reduced-motion: no-preference) {
  .moving .vertex {
    transition:
      left 200ms ease-out,
      top 200ms ease-out;
  }
  .moving .strings,
  .moving .tie {
    opacity: 0.25;
  }
}
.chart button {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 0;
  font: 600 13px/1.2 var(--font-interface);
  touch-action: none;
}
.tie {
  width: 48px;
  height: 48px;
  color: var(--text-secondary);
  gap: 2px;
}
.tie[aria-pressed='true'] {
  color: var(--text-primary);
}
.tie span {
  position: absolute;
  bottom: 68%;
  font-size: 12px;
  font-weight: 550;
  max-width: 66px;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  padding: 2px 4px;
  background: var(--paper);
  border-radius: 3px;
}
.tie span.steep {
  bottom: auto;
  left: 70%;
}
.tie::before {
  content: '';
  width: 6px;
  height: 6px;
  background: var(--surface-workbench);
  border: 1px solid currentColor;
  border-radius: 50%;
}
.tie:not(:empty)::before {
  display: none;
}
.tie i {
  width: 0;
  height: 0;
  border-left: 8px solid currentColor;
  border-block: 4px solid transparent;
}
.vertex {
  width: 28%;
  min-height: 44px;
  color: var(--text-primary);
  white-space: normal;
}
.vertex.group {
  opacity: 1;
}
.nameplate {
  width: max-content;
  max-width: 100%;
  display: grid;
  place-items: center;
  gap: 3px;
  background: var(--surface-workbench);
  padding: 7px 9px;
  border-radius: 4px;
  box-shadow:
    0 0 0 0.6px var(--border),
    0 3px 9px -5px #10152136;
}
.nameplate strong {
  max-width: 100%;
  min-width: 0;
  font: 650 16px/1.3 var(--book-type);
  overflow-wrap: anywhere;
  text-wrap: balance;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.nameplate small {
  font: 11px/1.35 var(--font-interface);
  color: var(--text-secondary);
  max-width: 100%;
  min-width: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.nameplate .kind {
  display: flex;
  align-items: center;
  gap: 4px;
}
.nameplate svg {
  width: 13px;
  height: 13px;
}
.vertex:not(.person) .nameplate {
  background: var(--paper);
  box-shadow: none;
  padding: 3px 4px;
}
.vertex:not(.person) strong {
  font: 550 13px/1.4 var(--font-interface);
}
.vertex[aria-pressed='true'] .nameplate {
  background: var(--text-primary);
  color: var(--surface-workbench);
  padding: 10px 12px;
  box-shadow:
    0 0 0 3px var(--paper),
    0 0 0 3.7px var(--text-muted);
}
.vertex[aria-pressed='true'] strong {
  font: 690 18px/1.2 var(--book-type);
}
.vertex[aria-pressed='true'] small {
  color: inherit;
  opacity: 0.78;
}
.vertex.long strong {
  font-size: 14px;
}
.chart-tools,
.parties,
.pairing {
  display: flex;
  gap: 8px;
  align-items: center;
}
.chart-tools {
  border-bottom: 1px solid var(--hairline-soft);
  gap: 0;
}
.chart-tools button,
.pairing button {
  min-height: 48px;
  padding: 0;
  font-size: 14px;
}
.chart-tools button {
  min-width: 48px;
}
.chart-tools button:first-child {
  gap: 8px;
}
.pairing .step {
  min-width: 48px;
  font-size: 13px;
  display: flex;
  gap: 3px;
  font-weight: 480;
  color: var(--text-secondary);
}
.chart-tools svg {
  width: 20px;
  height: 20px;
}
.pairing button {
  font-weight: 630;
  font-size: 16px;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.pairing:has(.parties) {
  flex-wrap: wrap;
  row-gap: 0;
}
.parties {
  min-width: 0;
  max-width: 100%;
}
.parties :is(button, span, small) {
  text-wrap: balance;
  white-space: normal;
  text-align: left;
  overflow-wrap: anywhere;
  line-height: 1.45;
}
.parties svg {
  flex: none;
}
.pairing .rule {
  width: 18px;
  height: 1px;
  background: var(--border);
  flex: none;
}
.pairing .verb {
  flex: none;
  max-width: min(8em, 32vw);
}
.proposed {
  display: inline-block;
  font: 12px/1.45 var(--font-interface);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 0 4px;
  margin-right: 6px;
  vertical-align: 1px;
}
@media (max-width: 350px) {
  .parties,
  .pairing {
    column-gap: 4px;
  }
  .vertex .nameplate {
    padding-inline: 6px;
  }
  .vertex[aria-pressed='true'] .nameplate {
    padding-inline: 8px;
  }
  .vertex strong {
    font-size: 14px;
  }
  .vertex[aria-pressed='true'] strong {
    font-size: 16px;
  }
}
.pairing .source {
  display: flex;
  gap: 3px;
  font-size: 13px;
  font-weight: 450;
  color: var(--text-secondary);
  margin-left: auto;
  flex: none;
}
.pairing svg {
  width: 16px;
  height: 16px;
}
.detail p {
  font: 16px/1.8 var(--book-type);
  text-wrap: pretty;
}
.connections nav {
  position: absolute;
  inset: 0 0 auto;
  background: var(--surface-workbench);
  max-height: min(100%, 260px);
  overflow: auto;
  overscroll-behavior: contain;
}
.connections nav .close {
  background: var(--surface-workbench);
  position: sticky;
  top: 0;
  font-weight: 650;
}
.connections nav button {
  width: 100%;
  padding: 0;
  justify-content: space-between;
  border-bottom: 1px solid var(--hairline-soft);
}
.portraits.chart,
.portraits.chart button {
  touch-action: pan-y pinch-zoom;
}
.chart.portraits {
  --paper: var(--surface-workbench);
  background: var(--paper);
  border-radius: 0;
}
.portraits.chart.compact:not(.two-nodes) {
  height: 218px;
}
.portraits.chart.compact.dense {
  height: 316px;
}
.portraits.chart.two-nodes {
  height: 120px;
}
.portraits .strings .direct {
  stroke-opacity: 0.4;
}
.portraits .strings .chosen {
  stroke-opacity: 1;
}
.portraits .vertex {
  width: max-content;
  max-width: 36%;
  min-width: 48px;
  min-height: 48px;
}
.portraits .vertex .nameplate {
  background: var(--paper);
  box-shadow: none;
  color: var(--text-primary);
  padding: 4px;
}
.portraits .vertex strong {
  font-size: 18px;
}
.portraits .vertex[aria-pressed='true'] strong {
  font-size: 23px;
}
.portraits .vertex.long strong {
  font-size: 15px;
}
.portraits .vertex small {
  opacity: 1;
  font-size: 13px;
  color: var(--text-secondary);
}
.evidence {
  border-top: 1px solid var(--hairline-soft);
}
.evidence .pairing {
  min-height: 48px;
}
.citations {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  scrollbar-width: none;
}
.citations button {
  flex: none;
  min-width: 48px;
  font: 400 14px/1.5 var(--font-interface);
  color: var(--text-secondary);
}
.citations button[aria-pressed='true'] {
  color: var(--text-primary);
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 7px;
  text-decoration-thickness: 2px;
}
.evidence p {
  overflow-wrap: anywhere;
}
</style>
