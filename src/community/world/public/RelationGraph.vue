<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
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
  direct: Boolean,
  mentions: Boolean,
})
const emit = defineEmits(['pick', 'origin', 'focus'])
const sheet = ref()
const list = ref(false)
const centerId = ref(props.memory?.actor || props.initial)
const focus = computed(() =>
  props.graph.nearby.has(centerId.value) ? centerId.value : props.graph.nodes[0].id,
)
const area = computed(() => neighbourhood(props.graph, focus.value, props.direct, props.memory?.line))
const { attach, frame, project, center, zoom, scale, max } = useWorldCamera()
// Persist just the two end points and evidence number in the current reading scope.
// A refresh produces new edge objects, even with the same edition and progress.
const selected = shallowRef(props.memory?.line)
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
const page = computed(() => matched.value?.evidence[selected.value?.page]
  ? selected.value.page : Math.max(0, atChapter(line.value)))
const evidence = (edge) => edge.evidence[edge === line.value ? page.value : 0]
const link = computed(() => line.value && evidence(line.value))
function chooseLine(edge, index = Math.max(0, atChapter(edge))) {
  const { a, b } = edge
  selected.value = { a, b, page: index }
  props.memory?.selectLine(selected.value, focus.value)
}
const pairOnly = computed(
  () =>
    area.value.positions.size === 2 && link.value && !link.value.at && !link.value.text && !link.value.label,
)
const icon = { place: 'map-pin', event: 'clock', group: 'users-three', concept: 'book-open' }
const object = (id) => props.graph.byId.get(id)
// When several people share a surname, distinguish them by their given names.
const initials = computed(() => {
  const people = props.graph.nodes.filter((n) => n.kind === 'person')
  const characters = people.map((item) => [item.id, Array.from(item.name)])
  const used = new Set(),
    shared = new Set()
  for (const [, [first]] of characters) {
    if (used.has(first)) shared.add(first)
    used.add(first)
  }
  return new Map(
    characters.map(([id, name]) => {
      const first = name[0]
      return [id, shared.has(first) && /\p{Script=Han}/u.test(first) ? name.at(-1) : first]
    }),
  )
})
const layout = computed(() => {
  if (!frame.value) return
  const nodes = new Map()
  for (const [id, uv] of area.value.positions) nodes.set(id, { ...project(...uv), item: object(id) })
  const lines = area.value.lines.map((e) => {
    const { directed, label, a: from, b: to } = evidence(e)
    const a = nodes.get(from),
      b = nodes.get(to)
    const dx = b.x - a.x, dy = b.y - a.y
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
    const bend = props.direct ? 0.105 : 0
    return {
      edge: e,
      path: 'M' + a.x + ' ' + a.y + 'Q' + (x - dy * bend) + ' ' + (y + dx * bend) + ' ' + b.x + ' ' + b.y,
      directed,
      label,
      x: x - dy * bend / 2,
      y: y + dx * bend / 2,
      angle: Math.atan2(dy, dx),
    }
  })
  return { nodes: [...nodes.values()], lines }
})
function focusOn(id) {
  if (typeof id === 'symbol') return
  emit('focus', id)
  list.value = false
  selected.value = null
  centerId.value = id
  props.memory?.focus(id)
  center()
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
onMounted(() => attach(sheet.value, null, props.memory?.camera))
</script>

<template>
  <section class="connections" aria-label="人物关系图">
    <div
      class="chart"
      :class="{ 'two-nodes': area.positions.size === 2, compact }"
      tabindex="0"
      aria-label="关系图，点选人物查看关联，双指缩放"
    >
      <div class="paper" ref="sheet"></div>
      <template v-if="layout">
        <svg class="strings" fill="none" aria-hidden="true">
          <path
            v-for="({ path, edge }, i) of layout.lines"
            :key="i"
            :d="path"
            :class="{ chosen: edge === line, direct: edge.a === focus || edge.b === focus }"
          />
        </svg>
        <button
          v-for="({ x, y, edge, angle, directed, label }, i) of layout.lines"
          class="tie"
          :key="i"
          :aria-label="describe(edge)"
          :aria-pressed="edge === line"
          :style="{ left: x + 'px', top: y + 'px' }"
          @click="chooseLine(edge)"
        >
          <span v-if="label && !mentions">{{ label }}</span>
          <i v-if="directed" :style="{ transform: 'rotate(' + angle + 'rad)' }"></i>
        </button>
        <button
          v-for="{ item, x, y } of layout.nodes"
          :key="item.id"
          class="vertex"
          :class="{ near: graph.nearby.get(focus).has(item.id), group: item.kind === 'group' }"
          :disabled="item.kind === 'group'"
          :aria-label="item.name"
          :aria-pressed="item.id === focus"
          :style="{ left: x + 'px', top: y + 'px' }"
          @click="choose(item)"
        >
          <b v-if="item.kind === 'person'">{{ initials.get(item.id) }}</b>
          <b v-else class="symbol"><InkIcon :name="icon[item.kind]" /></b>
          <span>{{ item.name }}</span>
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
    <div v-else-if="link && !pairOnly" class="detail" aria-live="polite">
      <div class="pairing">
        <span v-if="object(link.a).kind === 'group'">{{ object(link.a).name }}</span>
        <button v-else @click="$emit('pick', link.a)">{{ object(link.a).name }}</button>
        <small v-if="link.label">{{ link.label }}</small>
        <InkIcon v-if="link.directed" name="arrow-right" />
        <span v-else-if="!link.label" class="rule"></span>
        <button @click="$emit('pick', link.b)">{{ object(link.b).name }}</button>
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
      <p v-if="link.text || object(link.a).kind === 'group'">{{ link.text || object(link.a).text }}</p>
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
  background: var(--paper);
  border-radius: 7px;
  touch-action: none;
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
  color: var(--text-primary);
  opacity: 0.12;
  mask-image: radial-gradient(ellipse, #000 26%, transparent 86%);
  background: radial-gradient(currentColor 0.6px, transparent 0.85px) center / 15px 15px;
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
  stroke-opacity: 0.95;
  stroke: var(--text-primary);
  stroke-width: 1.4;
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
  white-space: nowrap;
  font-weight: 500;
}
.tie span,
.vertex span {
  padding: 3px 4px;
  background: var(--paper);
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
  width: min(27%, 112px);
  height: 48px;
  color: var(--text-primary);
}
.vertex.group {
  opacity: 1;
}
.vertex b {
  border: 1px solid var(--border);
  width: 37px;
  height: 37px;
  border-radius: 50%;
  background: var(--surface-workbench);
  display: grid;
  place-items: center;
  font: 700 18px/1 var(--book-type);
}
.vertex b.symbol {
  border-radius: 10px;
  width: 32px;
  height: 32px;
}
.vertex .symbol svg {
  width: 17px;
  height: 17px;
}
.vertex span {
  position: absolute;
  top: calc(50% + 19px);
  white-space: nowrap;
  max-width: 100%;
  text-overflow: ellipsis;
  overflow: hidden;
}
.vertex[aria-pressed='true'] b {
  color: var(--surface-workbench);
  background: var(--text-primary);
  border-color: var(--text-primary);
  box-shadow:
    0 0 0 3px var(--paper),
    0 0 0 4px var(--text-muted);
}
.vertex[aria-pressed='true'] span {
  top: calc(50% + 24px);
}
.chart-tools,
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
.pairing .rule {
  width: 18px;
  height: 1px;
  background: var(--border);
  flex: none;
}
.pairing small {
  flex: none;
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
</style>
