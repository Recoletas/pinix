<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'
const Atlas = defineAsyncComponent(() => import('../world/public/Atlas.vue'))
const props = defineProps({ sites: Map, term: String, memory: Object })
defineEmits(['source', 'pick'])

const symbols = [
  [/桥$/, 'bridge'], [/剧院$/, 'mask-happy'], [/(码头|渡口|港)$/, 'anchor-simple'],
  [/(店|市|市场)$/, 'storefront'], [/钟楼$/, 'clock'], [/塔$/, 'lighthouse'],
  [/学院$|学校$|书院$/, 'graduation-cap'], [/医院$/, 'hospital'], [/银行$|海关$/, 'bank'],
  [/教堂$|神庙$|寺$/, 'church'], [/阁$|殿$|堡$|城门$/, 'castle-turret'],
  [/[山谷岛]$/, 'mountains'], [/[河湾湖]$/, 'waves'], [/[街巷路]$/, 'road-horizon'],
  [/站$/, 'train-simple'], [/[楼城镇]$/, 'buildings'], [/村$|馆$/, 'house-line'],
]
const symbol = (name) => symbols.find(([test]) => test.test(name))?.[1] || 'map-pin'
const choosing = ref(false)
const atlas = ref()
defineExpose({
  back() {
    if (atlas.value?.closeList()) return true
    if (!choosing.value) return false
    choosing.value = false
    return true
  },
})
const ordered = computed(() => [...props.sites.values()].sort((a, b) => b.pins.length - a.pins.length))
const site = computed(() => props.sites.get(props.memory.center || props.term) || ordered.value[0])
const center = computed(() => site.value.center)
const points = computed(() =>
  site.value.pins.map(({ pin, dx, dy, hit }) => ({
    id: pin.id, name: pin.name, kind: pin.kind, symbol: symbol(pin.name),
    x: 50 + 26 * dx,
    y: 46 + 30 * dy,
    hit,
  })),
)
const archive = computed(() => ({
  objects: [{ ...center.value, x: 50, y: 46, symbol: symbol(center.value.name) }, ...points.value],
}))
const point = computed(() => points.value.find((p) => p.id === props.memory.pin) || points.value[0])
function locate(name) {
  if (name !== center.value.id) props.memory.chooseCenter(name)
  choosing.value = false
}
function select(name) {
  if (name === center.value.id) choosing.value = !choosing.value
  else {
    props.memory.focusPin(name)
    choosing.value = false
  }
}
</script>
<template>
  <section class="bearings" aria-label="原文方位">
    <Atlas ref="atlas" :key="center.id" paper :memory="memory.map" :archive="archive" :focus="point.id" @select="select">
      <template #drawing>
        <svg viewBox="0 0 300 200" aria-hidden="true" class="grid">
          <g fill="none" stroke="currentColor">
            <g stroke-width=".72" opacity=".2">
              <circle cx="150" cy="92" r="79" stroke-dasharray=".6 5.6" />
              <path d="M0 92H300M150 0V200" stroke-dasharray="2 5" />
            </g>
            <path
              v-for="p in points"
              :key="p.id"
              :d="'M150 92L' + 3 * p.x + ' ' + 2 * p.y"
              :opacity="p.id === point.id ? 0.82 : 0.38"
              :stroke-dasharray="p.id === point.id ? null : '3 3'"
              vector-effect="non-scaling-stroke"
            />
          </g>
        </svg>
      </template>
      <template #tools>
        <button class="pivot" :aria-expanded="choosing" @click="choosing = !choosing">
          <InkIcon name="compass" /><strong>{{ center.name }}</strong
          ><InkIcon name="caret-down" />
        </button>
      </template>
    </Atlas>
    <span class="north" aria-hidden="true">北<i /></span>
    <div v-if="choosing" class="centers">
      <button
        v-for="{ center: c } in ordered"
        :key="c.id"
        :aria-pressed="c.id === center.id"
        @click="locate(c.id)"
      >
        {{ c.name }}<InkIcon v-if="c.id === center.id" name="check" />
      </button>
    </div>
    <template v-else>
      <button class="source" @click="$emit('source', point.hit)">
        <span>{{ point.hit.quote }}</span
        ><InkIcon name="arrow-up-right" />
      </button>
      <div class="caption">
        <small>只示方位，距离未定</small>
        <button v-if="sites.get(point.id).pins.length > 1" @click="locate(point.id)">
          以{{ point.name }}为中心<InkIcon name="arrow-right" />
        </button>
        <button v-else @click="$emit('pick', point.id)">
          查{{ point.name }}<InkIcon name="arrow-right" />
        </button>
      </div>
    </template>
  </section>
</template>
<style scoped>
.bearings {
  position: relative;
  margin-block: 12px;
}
.bearings :deep(.surface) {
  min-height: 186px;
  border-radius: 10px;
  background: linear-gradient(155deg, var(--paper-fold), var(--surface-workbench), var(--paper-fold));
  box-shadow: inset 0 0 0 1px var(--hairline-soft);
}
.grid {
  width: 100%;
  height: 100%;
  display: block;
}
.north {
  font: 600 11px/1.4 var(--book-type);
  position: absolute;
  top: 10px;
  left: 14px;
  pointer-events: none;
}
.north i {
  display: block;
  margin: 1px auto;
  width: 8px;
  height: 16px;
  clip-path: polygon(50% 0, 100% 100%, 50% 74%, 0 100%);
  background: currentColor;
}
.pivot {
  gap: 6px;
  min-width: 0;
  padding: 0;
}
.pivot strong {
  font: 650 16px var(--book-type);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pivot svg:last-child,
.source svg,
.caption svg,
.centers svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.source,
.centers button,
.caption {
  display: flex;
  width: 100%;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 0;
}
.source {
  text-align: left;
  font: 500 16px/1.8 var(--prose);
}
.caption {
  font-size: 13px;
  color: var(--text-secondary);
}
.caption small {
  font-size: 12px;
  flex: none;
}
.caption button {
  padding: 0;
  gap: 4px;
}
.centers {
  max-height: 192px;
  overflow: auto;
}
</style>
