<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { useWorldCamera } from '../worldCamera'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { imageUrl } from '../../shell/runtime/scope'
import { arrangeLabels } from '../../../services/community/atlasLabels'

const props = defineProps({
  archive: { type: Object, required: true },
  focus: String,
  priority: Set,
  memory: Object,
  drawing: String,
  compact: Boolean,
  expanded: Boolean,
  localUrl: String,
  marking: Boolean,
  paper: Boolean,
})
const emit = defineEmits(['select', 'ready', 'mark', 'expand'])
const container = ref(),
  artwork = ref()
const failed = ref(false)
const pins = shallowRef([])
const choices = ref([])
const ratio = ref(1.5)
const overview = ref(false)
const places = computed(() => props.archive.objects.filter((o) => o.kind === 'place'))
const visible = (o) => Number.isFinite(o.x) && Number.isFinite(o.y)
const { frame, attach, detach, center, zoom, project, scale, max } = useWorldCamera()
const points = computed(() => {
  if (!container.value) return []
  const context = document.createElement('canvas').getContext('2d')
  context.font = '600 13px ' + getComputedStyle(container.value).fontFamily
  const rank = (p) => Number(props.priority?.has(p.object.id) ?? false)
  return places.value
    .filter(visible)
    .map((object) => ({
      object,
      size: Math.min(120, Math.max(50, Math.ceil(context.measureText(object.name).width) + 20)),
    }))
    .sort((a, b) => rank(b) - rank(a))
})

// The sheet and the labels share the same camera, including after rotation.
// Only the artwork scales. Touch targets and names stay at reading size.
watch([frame, () => props.focus, points], () => {
  if (!frame.value) return
  const { width, height } = frame.value
  const targets = points.value.map((p) => ({ ...p, ...project(p.object.x / 100, p.object.y / 100) }))
  pins.value = arrangeLabels(targets, width, height, props.focus, pins.value, props.paper)
})
watch(places, () => {
  choices.value = []
})
function reveal(id, fromLink = false) {
  const place = places.value.find((o) => o.id === id)
  if (!frame.value || !place || !visible(place)) return false
  const u = place.x / 100,
    v = place.y / 100
  const { x, y } = project(u, v)
  const { width, height, k } = frame.value
  if (fromLink || x < 18 || x > width - 18 || y < 22 || y > height - 22)
    center(u, v, fromLink ? Math.max(k, 1.55) : k)
  return true
}
function select(id) {
  choices.value = []
  emit('select', id)
  reveal(id)
}
function open(pin) {
  if (pin.items.length === 1) select(pin.items[0].id)
  else choices.value = pin.items
}
function mark(e) {
  if (!frame.value || e.target.closest('button')) return
  if (!props.marking) return props.compact && emit('expand')
  const r = artwork.value.getBoundingClientRect()
  const percent = (n) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 100
  emit('mark', { x: percent((e.clientX - r.left) / r.width), y: percent((e.clientY - r.top) / r.height) })
}
function fit() {
  overview.value = !overview.value
  center()
}
function zoomAt(step) {
  zoom(
    step,
    pins.value.find((p) => p.items[0].id === props.focus),
  )
}
function imageFailed() {
  detach()
  failed.value = true
}
async function ready() {
  const img = artwork.value
  if (!props.paper) ratio.value = img.naturalWidth / img.naturalHeight
  await nextTick()
  if (img !== artwork.value) return
  const saved = props.memory
  if (saved && saved.drawing !== props.drawing) Object.assign(saved, { drawing: props.drawing, center: null })
  // Begin close enough for a one-finger drag. Keep an overview one tap away.
  const list = points.value.map((p) => p.object)
  const mid = (key) => {
    const axis = list.map((p) => p[key] / 100)
    return list.length ? Math.max(0.46, Math.min(0.54, (Math.min(...axis) + Math.max(...axis)) / 2)) : 0.5
  }
  attach(img, { scale: 1.22, center: props.paper ? [0.5, 0.5] : [mid('x'), mid('y')] }, saved)
}
onMounted(() => {
  if (props.paper) ready()
})
watch(
  () => !!frame.value,
  (yes) => {
    if (!yes) return
    emit('ready')
  },
)
defineExpose({
  closeList() {
    if (!choices.value.length) return false
    choices.value = []
    return true
  },
  reveal,
})
</script>
<template>
  <section class="plate">
    <div v-if="failed" class="atlas-error row">
      <small role="status">地图未能载入</small>
      <button @click="failed = false"><InkIcon name="arrow-clockwise" />重试</button>
    </div>
    <div
      v-else
      ref="container"
      class="surface"
      :class="{ marking, compact, paper, expanded: expanded && !overview, overview }"
      @click="mark"
      :style="{ aspectRatio: ratio, '--aspect': ratio }"
      tabindex="0"
      :aria-label="places.length ? '作品地图，双指缩放，轻点地名查看故事' : '作品地图，双指缩放'"
    >
      <div v-if="paper" ref="artwork" class="atlas-art" :class="{ available: !!frame }">
        <slot name="drawing" />
      </div>
      <img
        v-else
        ref="artwork"
        :src="localUrl || imageUrl(archive.map)"
        class="atlas-art"
        alt=""
        draggable="false"
        :class="{ available: !!frame }"
        @load="ready"
        @error="imageFailed"
      />
      <div class="pin-layer">
        <template v-for="pin in pins" :key="pin.items[0].id">
          <button
            v-if="!paper"
            tabindex="-1"
            aria-hidden="true"
            @click="open(pin)"
            class="pin-point"
            :class="{ current: pin.items[0].id === focus }"
            :style="{ transform: 'translate(' + pin.x + 'px,' + pin.y + 'px)' }"
          >
            <i class="pin-dot"></i>
          </button>
          <button
            type="button"
            class="atlas-pin"
            :class="{ focused: focus === pin.items[0].id, origin: paper && pin.items[0] === places[0], west: pin.left < pin.x }"
            :style="{ transform: 'translate(' + pin.left + 'px,' + pin.top + 'px)', width: pin.w + 'px' }"
            :aria-label="
              pin.items.length > 1
                ? (paper || focus === pin.items[0].id ? pin.items[0].name + '，' : '') +
                  (paper ? '这一方向有 ' : '附近 ') +
                  pin.items.length +
                  ' 个地点，选择查看'
                : pin.items[0].name
            "
            :aria-pressed="pin.items[0].id === focus"
            @click="open(pin)"
          >
            <InkIcon v-if="paper" :name="pin.items[0].symbol" />
            <span>{{
              !paper && pin.items.length > 1 && focus !== pin.items[0].id ? pin.items.length + ' 处' : pin.items[0].name
            }}</span>
            <b v-if="pin.items.length > 1 && (paper || focus === pin.items[0].id)">{{ pin.items.length }}</b>
          </button>
        </template>
      </div>
    </div>
    <aside v-if="!compact">
      <slot name="tools">
        <button
          v-if="places.length && !marking"
          :aria-expanded="Boolean(choices.length)"
          @click="choices = choices.length ? [] : places"
        >
          <InkIcon name="list" />地点
        </button>
      </slot>
      <span class="spacer"></span>
      <template v-if="frame">
        <button aria-label="缩小" :disabled="scale <= 1" @click="zoomAt(-1)"><InkIcon name="minus" /></button>
        <button aria-label="放大" :disabled="scale >= max" @click="zoomAt(1)"><InkIcon name="plus" /></button>
        <button aria-label="查看全图" :aria-pressed="overview" @click="fit">
          <InkIcon name="corners-out" />
        </button>
      </template>
    </aside>
    <nav v-if="choices.length || (compact && failed && places.length)" class="atlas-list" :class="{ fallback: compact && failed }" aria-label="地点清单">
      <div v-if="!compact || !failed" class="row">
        <small>地点</small>
        <button aria-label="返回地图" @click="choices = []"><InkIcon name="x" /></button>
      </div>
      <button v-for="o in compact && failed ? places : choices" :key="o.id" :aria-pressed="o.id === focus" @click="select(o.id)">
        <span>{{ o.name }}</span
        ><small v-if="!visible(o)">未标注</small><InkIcon name="caret-right" />
      </button>
    </nav>
  </section>
</template>
<style scoped>
.plate {
  position: relative;
}
.surface {
  overflow: hidden;
  position: relative;
  background: var(--surface-workbench-muted);
  touch-action: none;
}
.surface.compact,
.surface.expanded {
  container-type: size;
}
.surface.expanded {
  width: 100%;
  height: var(--map-height);
}
.surface.compact .atlas-art,
.surface.expanded .atlas-art {
  width: max(100%, calc(100cqh * var(--aspect)));
  height: auto;
  max-width: none;
}
.surface.overview {
  max-width: calc(58svh * var(--aspect));
  margin-inline: auto;
}
.surface.marking {
  cursor: crosshair !important;
}
.surface.marking .pin-layer {
  pointer-events: none;
}
.surface.marking .pin-layer button {
  pointer-events: none;
}
.atlas-art {
  position: absolute;
  inset: 0 auto auto 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  opacity: 0;
  pointer-events: none;
}
.surface.compact .atlas-art:not(.available) {
  transform: scale(1.22);
  opacity: 1;
}
.atlas-art.available {
  opacity: 1;
}
.pin-point {
  position: absolute;
  left: -22px;
  top: -22px;
  width: 44px;
  height: 44px;
  padding: 0;
  pointer-events: auto;
}
.plate aside {
  display: flex;
  align-items: center;
}
.plate aside svg {
  width: 20px;
  height: 20px;
}
.plate aside button {
  min-width: 48px;
  min-height: 48px;
}
.plate aside button:first-child {
  font-size: 14px;
}
.pin-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.pin-dot {
  position: absolute;
  left: 18px;
  top: 18px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ink-photo);
  border: 1.5px solid var(--paper-photo);
  box-shadow: 0 0 0 1px #23232299;
}
.current .pin-dot {
  left: 16px;
  top: 16px;
  width: 12px;
  height: 12px;
  border-width: 2px;
  box-shadow:
    0 0 0 1px #232322,
    0 1px 5px #0006;
}
.atlas-pin {
  z-index: 1;
  pointer-events: auto;
  padding: 0;
  height: 44px;
  position: absolute;
  top: 0;
  left: 0;
  font: 600 13px/1.4 var(--font-interface);
  color: var(--ink-photo);
  white-space: nowrap;
  touch-action: none;
}
.atlas-pin::before {
  content: '';
  position: absolute;
  top: 50%;
  right: 100%;
  width: 13px;
  height: 1px;
  background: var(--ink-photo);
  box-shadow: 0 1px 0 #ffffffb0;
}
.atlas-pin.west::before {
  right: auto;
  left: 100%;
}
.atlas-pin span {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 4px 6px;
  border-radius: 4px;
  background: rgb(255 255 252 / 92%);
  box-shadow: 0 1px 4px #0002;
}
.atlas-pin b {
  position: absolute;
  top: 0;
  right: -3px;
  border-radius: 10px;
  color: var(--ink-photo);
  padding-inline: 4px;
  font-size: 11px;
  background: var(--paper-photo);
  border: 1px solid #202020;
}
.atlas-pin.focused span {
  background: var(--ink-photo);
  color: var(--paper-photo);
}
.paper .atlas-pin {
  flex-direction: column;
  justify-content: flex-start;
  height: 54px;
  gap: 1px;
  font: 640 14px/21px var(--book-type);
  color: var(--text-primary);
}
.paper .atlas-pin::before {
  display: none;
}
.paper .atlas-pin span {
  background: none;
  color: inherit;
  box-shadow: none;
  text-shadow: 0 0 3px var(--paper-fold), 0 0 5px var(--surface-workbench);
  padding: 0;
}
.paper .atlas-pin svg {
  width: 32px;
  height: 32px;
  flex: none;
  padding: 5px;
  border-radius: 50%;
  background: var(--paper-fold);
}
.paper .atlas-pin.focused svg {
  background: var(--text-primary);
  color: var(--surface-workbench);
  box-shadow: 0 0 0 2px var(--surface-workbench), 0 0 0 3px var(--hairline);
}
.paper .atlas-pin.origin svg {
  background: var(--surface-workbench);
  box-shadow: inset 0 0 0 1px var(--text-secondary), 0 0 0 2px var(--surface-workbench);
}
.paper .atlas-pin b {
  top: -2px;
  left: calc(50% + 11px);
  right: auto;
  min-width: 16px;
  padding: 0 3px;
  font: 600 11px/14px var(--font-interface);
  color: var(--text-primary);
  background: var(--surface-workbench);
  border: 1px solid var(--hairline);
}
.atlas-list {
  position: absolute;
  inset: auto 0 0;
  max-height: min(100%, 270px);
  overflow: auto;
  z-index: 2;
  overscroll-behavior: contain;
  padding: 0 14px;
  background: var(--surface-workbench);
  box-shadow: var(--shadow-workbench-float);
}
.atlas-list .row {
  position: sticky;
  top: 0;
  background: var(--surface-workbench);
}
.atlas-list > button {
  width: 100%;
  text-align: left;
  border-top: 1px solid var(--hairline-soft);
}
.atlas-list > button span {
  flex: 1;
  min-width: 0;
}
.atlas-list svg {
  width: 17px;
  color: var(--text-secondary);
}
.atlas-error {
  padding-inline: 14px;
}
.atlas-error svg { width: 16px; height: 16px; }
.atlas-list.fallback {
  position: static;
  max-height: min(27svh, 220px);
  box-shadow: none;
  background: transparent;
}
.atlas-list button[aria-pressed='true'] { font-weight: 650; }
</style>
