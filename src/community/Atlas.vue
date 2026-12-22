<script>
let lastView
</script>
<script setup>
import { nextTick, onMounted, onBeforeUnmount, ref } from 'vue'
import { ChevronRight, X } from 'lucide-vue-next'
import Map from 'ol/Map.js'
import View from 'ol/View.js'
import ImageLayer from 'ol/layer/Image.js'
import ImageSource from 'ol/source/Image.js'
import Projection from 'ol/proj/Projection.js'
import 'ol/ol.css'
import { imageUrl } from './state'
const props = defineProps({ archive: Object, focus: String })
const emit = defineEmits(['select'])
const container = ref(),
  list = ref()
let map,
  resize,
  active = true
const failed = ref(false)
const pins = ref([]),
  choices = ref([])
const viewKey = props.archive.map.split('/')[0]
async function open(pin) {
  if (pin.list.length === 1) return select(pin.list[0].id)
  choices.value = choices.value[0] === pin.list[0] ? [] : pin.list
  await nextTick()
  list.value?.scrollIntoView({ block: 'nearest' })
}
function select(id) {
  choices.value = []
  emit('select', id)
}
function layout(points) {
  const [w, h] = map.getSize()
  const groups = []
  for (const p of points) {
    const [x, y] = map.getPixelFromCoordinate(p.coord)
    if (x < 0 || y < 0 || x > w || y > h) continue
    const width = p.width
    const left = Math.min(w - width - 3, Math.max(3, x - width / 2))
    let top = Math.min(h - 45, Math.max(1, y - 22))
    if (left + width > w - 105 && top + 44 > h - 54) top = h - 98
    const group = groups.find(
      (g) => Math.abs(top - g.top) < 44 && left < g.left + g.width + 3 && left + width + 3 > g.left,
    )
    if (group) group.list.push(p.object)
    else groups.push({ list: [p.object], left, top, width })
  }
  pins.value = groups
}
onMounted(async () => {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = imageUrl(props.archive.map)
  try {
    await image.decode()
  } catch {
    failed.value = true
    return
  }
  if (!active) return
  const w = image.naturalWidth,
    h = image.naturalHeight
  const extent = [0, 0, w, h]
  const projection = new Projection({ code: 'pinix-local', units: 'pixels', extent })
  const layer = new ImageLayer({
    source: new ImageSource({ projection, loader: () => ({ image, extent, resolution: 1, pixelRatio: 1 }) }),
  })
  const view = new View({ projection, extent, showFullExtent: true, maxZoom: 6 })
  map = new Map({ target: container.value, view, layers: [layer], controls: [] })
  const context = document.createElement('canvas').getContext('2d')
  context.font = '600 13px ' + getComputedStyle(container.value).fontFamily
  const points = props.archive.objects
    .filter((o) => o.kind === 'place' && Number.isFinite(o.x) && Number.isFinite(o.y))
    .map((o) => ({
      object: o,
      coord: [(w * o.x) / 100, h * (1 - o.y / 100)],
      width: Math.min(104, Math.max(66, Math.ceil(context.measureText(o.name).width) + 21)),
    }))
  const selected = points.find((p) => p.object.id === props.focus)
  if (selected) points.unshift(...points.splice(points.indexOf(selected), 1))
  map.updateSize()
  view.fit(extent)
  if (selected) {
    view.adjustZoom(0.75)
    view.setCenter(selected.coord)
  } else if (lastView?.key === viewKey) {
    view.setResolution(lastView.resolution)
    view.setCenter(lastView.center)
  }
  map.on('postrender', () => layout(points))
  map.on('movestart', () => {
    choices.value = []
  })
  resize = new ResizeObserver(() => map.updateSize())
  resize.observe(container.value)
})
onBeforeUnmount(() => {
  active = false
  resize?.disconnect()
  if (map && !props.focus)
    lastView = { key: viewKey, resolution: map.getView().getResolution(), center: map.getView().getCenter() }
  map?.dispose()
})
</script>
<template>
  <section v-if="!failed" class="plate" :class="{ choosing: choices.length }">
    <div class="surface">
      <div ref="container" tabindex="0" aria-label="作品地图，双指缩放，轻点地名查看故事"></div>
      <button
        v-for="pin in pins"
        :key="pin.list[0].id"
        class="atlas-pin"
        :class="{
          focused: focus === pin.list[0].id || choices[0] === pin.list[0],
          cluster: pin.list.length > 1 && pin.list[0].id !== focus,
        }"
        :aria-expanded="pin.list.length > 1 ? choices[0] === pin.list[0] : undefined"
        :style="{ left: pin.left + 'px', top: pin.top + 'px', width: pin.width + 'px' }"
        :aria-label="pin.list.length > 1 ? '附近 ' + pin.list.length + ' 个地点，选择查看' : pin.list[0].name"
        @click="open(pin)"
      >
        <span>{{
          pin.list.length > 1 && pin.list[0].id !== focus ? pin.list.length + ' 处' : pin.list[0].name
        }}</span>
      </button>
      <aside>
        <button aria-label="放大" @click="map?.getView().adjustZoom(1)">＋</button
        ><button aria-label="缩小" @click="map?.getView().adjustZoom(-1)">−</button>
      </aside>
    </div>
    <nav ref="list" v-if="choices.length" class="atlas-list" aria-label="附近的地点">
      <div class="row">
        <small class="spacer">附近 {{ choices.length }} 处</small>
        <button aria-label="返回地图" @click="choices = []"><X /></button>
      </div>
      <button v-for="o in choices" :key="o.id" @click="select(o.id)">
        <span>{{ o.name }}</span
        ><ChevronRight />
      </button>
    </nav>
  </section>
  <p v-else class="muted">地图暂时不可用，仍可查看地点列表。</p>
</template>
<style scoped>
.plate {
  margin: 8px 0 14px;
}
.surface {
  position: relative;
}
.surface > div {
  aspect-ratio: 1.5;
  overflow: hidden;
  border-radius: var(--control-radius);
  background: var(--surface-workbench-muted);
}
.plate aside {
  position: absolute;
  right: 8px;
  bottom: 8px;
  display: flex;
  background: var(--surface-workbench);
  box-shadow: var(--shadow-workbench);
  border-radius: 10px;
}
.atlas-list {
  max-height: min(32dvh, 234px);
  overflow-y: auto;
  scroll-padding-top: 44px;
  overscroll-behavior: contain;
}
.atlas-list .row {
  position: sticky;
  top: 0;
  background: var(--surface-workbench);
}
.atlas-list > button {
  width: 100%;
  justify-content: space-between;
  text-align: left;
  overflow-wrap: anywhere;
  border-top: 1px solid var(--hairline-soft);
  font-size: 15px;
}
.atlas-list svg {
  width: 17px;
  color: var(--text-secondary);
}
.plate .atlas-pin {
  display: flex;
  max-width: 8em;
  font: 600 13px/1.4 var(--font-interface);
  color: var(--text-primary);
  white-space: nowrap;
  padding: 0;
  position: absolute;
  height: 44px;
  text-shadow: 0 1px 3px var(--bg-secondary);
}
.atlas-pin span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--bg-secondary);
  box-shadow: var(--shadow-workbench);
}
.atlas-pin.cluster span {
  border-radius: 99px;
  padding-inline: 11px;
}
.atlas-pin.focused span {
  background: var(--workbench-action);
  color: var(--workbench-action-text);
  text-shadow: none;
}
</style>
