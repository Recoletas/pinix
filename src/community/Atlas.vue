<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { select as surface } from 'd3-selection'
import { zoom as gestures, zoomIdentity } from 'd3-zoom'
import InkIcon from './InkIcon.vue'
import { imageUrl } from './state'
import { arrangeLabels } from './atlasLabels'

const props = defineProps({
  archive: { type: Object, required: true },
  focus: String,
  priority: Set,
  memory: Object,
  drawing: String,
})
const emit = defineEmits(['select', 'ready'])
const container = ref(),
  artwork = ref()
const failed = ref(false),
  available = ref(false)
const pins = shallowRef([]),
  choices = ref([])
const ratio = ref('3 / 2')
const canOut = ref(false),
  canIn = ref(false)
const places = computed(() => props.archive.objects.filter((o) => o.kind === 'place'))
const visible = (o) => Number.isFinite(o.x) && Number.isFinite(o.y)
let observer, view, frame, width, height, fitScale, observerFrame
let points = []
const camera = gestures().clickDistance(5).duration(180)
const center = () => [width / 2, height / 2]

function select(id) {
  choices.value = []
  emit('select', id)
  reveal(id)
}
function open(pin) {
  if (pin.items.length === 1) return select(pin.items[0].id)
  choices.value = pin.items
}
function update() {
  if (!frame) return
  const projected = points.map((p) => {
    const [x, y] = frame.apply(p.coord)
    return { ...p, x: Math.round(x), y: Math.round(y) }
  })
  pins.value = arrangeLabels(projected, width, height, props.focus, pins.value)
}
function draw({ transform }) {
  frame = transform
  artwork.value.style.transform = 'matrix(' + [frame.k, 0, 0, frame.k, frame.x, frame.y] + ')'
  canOut.value = frame.k > fitScale + 1e-5
  canIn.value = frame.k < camera.scaleExtent()[1] - 1e-5
  update()
}
function persist() {
  if (!props.memory || !frame) return
  Object.assign(props.memory, {
    drawing: props.drawing,
    scale: frame.k / fitScale,
    center: frame.invert(center()),
  })
}
// The drawing and the labels use the same transform. Text stays screen sized.
function go(point, scale) {
  const k = Math.min(camera.scaleExtent()[1], Math.max(fitScale, scale))
  const target = zoomIdentity
    .translate(...center())
    .scale(k)
    .translate(-point[0], -point[1])
  view.call(
    camera.transform,
    camera.constrain()(
      target,
      [
        [0, 0],
        [width, height],
      ],
      camera.translateExtent(),
    ),
  )
}
function reveal(id, fromLink = false) {
  const point = points.find((p) => p.object.id === id)
  if (!point || !frame) return
  const [x, y] = frame.apply(point.coord)
  if (fromLink && !canOut.value) go(point.coord, fitScale * 1.5)
  else if (x < 18 || x > width - 18 || y < 22 || y > height - 22) go(point.coord, frame.k)
}
function zoom(step) {
  const pin = pins.value.find((p) => p.items[0].id === props.focus)
  view.call(camera.scaleBy, 2 ** step, pin ? [pin.x, pin.y] : center())
}
function key(e) {
  if (e.target !== container.value || !frame) return
  const deltas = { ArrowLeft: [1, 0], ArrowUp: [0, 1], ArrowRight: [-1, 0], ArrowDown: [0, -1] }
  if (e.key === '+' || e.key === '=') zoom(1)
  else if (e.key === '-') zoom(-1)
  else if (e.key === 'Home') fit()
  else if (deltas[e.key]) view.call(camera.translateBy, ...deltas[e.key].map((n) => (n * 64) / frame.k))
  else return
  e.preventDefault()
}
function fit() {
  choices.value = []
  const img = artwork.value
  go([img.naturalWidth / 2, img.naturalHeight / 2], fitScale)
}
function restore() {
  const { clientWidth: w, clientHeight: h } = container.value
  if (!w || !h || (width === w && height === h)) return
  const saved = props.memory?.drawing === props.drawing ? props.memory : undefined
  const factor = frame ? frame.k / fitScale : saved?.scale
  const focus = frame ? frame.invert(center()) : saved?.center
  width = w
  height = h
  const img = artwork.value
  fitScale = Math.min(w / img.naturalWidth, h / img.naturalHeight)
  camera
    .extent([
      [0, 0],
      [w, h],
    ])
    .scaleExtent([fitScale, Math.max(4 * fitScale, 2)])
  if (focus && factor > 1) go(focus, fitScale * factor)
  else fit()
  if (!available.value) {
    available.value = true
    emit('ready')
  }
}
function project() {
  if (!view) return
  const { naturalWidth: w, naturalHeight: h } = artwork.value
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = '600 13px ' + getComputedStyle(container.value).fontFamily
  points = places.value.filter(visible).map((object) => ({
    object,
    coord: [(w * object.x) / 100, (h * object.y) / 100],
    size: Math.min(120, Math.max(50, Math.ceil(ctx.measureText(object.name).width) + 20)),
  }))
  const rank = (p) => Number(props.priority.has(p.object.id))
  points.sort((a, b) => rank(b) - rank(a))
  choices.value = []
  update()
}
watch([places, () => props.priority], project)
watch(() => props.focus, update)
function ready() {
  const { naturalWidth: w, naturalHeight: h } = artwork.value
  ratio.value = w + ' / ' + h
  camera
    .translateExtent([
      [0, 0],
      [w, h],
    ])
    .on('zoom', draw)
    .on('end', persist)
  view = surface(container.value).call(camera)
  project()
  observer = new ResizeObserver(restore)
  observer.observe(container.value)
  observerFrame = requestAnimationFrame(restore)
}
defineExpose({
  closeList() {
    if (!choices.value.length) return false
    choices.value = []
    return true
  },
  reveal,
})
onBeforeUnmount(() => {
  cancelAnimationFrame(observerFrame)
  observer?.disconnect()
  camera.on('zoom end', null)
  view?.on('.zoom', null)
})
</script>
<template>
  <section class="plate">
    <div v-if="failed" class="atlas-error row">
      <small>底图加载失败，可从清单查地点。</small>
      <button @click="failed = false"><InkIcon name="arrow-clockwise" />重试</button>
    </div>
    <div
      v-else
      ref="container"
      class="surface"
      :style="{ aspectRatio: ratio }"
      tabindex="0"
      @keydown="key"
      aria-label="作品地图，双指缩放，轻点地名查看故事"
    >
      <img
        ref="artwork"
        :src="imageUrl(archive.map)"
        class="atlas-art"
        alt=""
        draggable="false"
        :class="{ available }"
        @load="ready"
        @error="failed = true"
      />
      <div class="pin-layer">
        <template v-for="pin in pins" :key="pin.items[0].id">
          <button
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
            :class="{ focused: focus === pin.items[0].id, west: pin.left < pin.x }"
            :style="{ transform: 'translate(' + pin.left + 'px,' + pin.top + 'px)', width: pin.w + 'px' }"
            :aria-label="
              pin.items.length > 1
                ? (focus === pin.items[0].id ? pin.items[0].name + '，' : '') +
                  '附近 ' +
                  pin.items.length +
                  ' 个地点，选择查看'
                : pin.items[0].name
            "
            :aria-pressed="pin.items[0].id === focus"
            @click="open(pin)"
          >
            <span>{{
              pin.items.length > 1 && focus !== pin.items[0].id ? pin.items.length + ' 处' : pin.items[0].name
            }}</span>
            <b v-if="pin.items.length > 1 && focus === pin.items[0].id">{{ pin.items.length }}</b>
          </button>
        </template>
      </div>
    </div>
    <aside>
      <button :aria-expanded="Boolean(choices.length)" @click="choices = choices.length ? [] : places">
        <InkIcon name="list" />地点
      </button>
      <span class="spacer"></span>
      <template v-if="available">
        <button aria-label="缩小" :disabled="!canOut" @click="zoom(-1)"><InkIcon name="minus" /></button>
        <button aria-label="放大" :disabled="!canIn" @click="zoom(1)"><InkIcon name="plus" /></button>
        <button aria-label="查看全图" @click="fit"><InkIcon name="corners-out" /></button>
      </template>
    </aside>
    <nav v-if="choices.length" class="atlas-list" aria-label="地点清单">
      <div class="row">
        <small>地点</small>
        <button aria-label="返回地图" @click="choices = []"><InkIcon name="x" /></button>
      </div>
      <button v-for="o in choices" :key="o.id" @click="select(o.id)">
        <span>{{ o.name }}</span
        ><small v-if="!visible(o) || failed">未标注</small><InkIcon name="caret-right" />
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
.atlas-art {
  position: absolute;
  inset: 0 auto auto 0;
  transform-origin: top left;
  max-width: none;
  max-height: none;
  width: auto;
  height: auto;
  opacity: 0;
  pointer-events: none;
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
  background: #232322;
  border: 1.5px solid white;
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
  color: #1a1a1a;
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
  background: #232322;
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
  border-radius: 5px;
  background: rgb(255 255 252 / 84%);
  box-shadow: 0 1px 4px #0002;
}
.atlas-pin b {
  position: absolute;
  top: 0;
  right: -3px;
  border-radius: 10px;
  color: #1a1a1a;
  padding-inline: 4px;
  font-size: 11px;
  background: white;
  border: 1px solid #202020;
}
.atlas-pin.focused span {
  background: #1a1a1a;
  color: #fff;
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
</style>
