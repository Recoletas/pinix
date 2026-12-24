<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch, onMounted } from 'vue'
import { FloatingPanel } from 'vant'
import { options } from './state'
import { connections } from './worldScene'
import WorldRecord from './WorldRecord.vue'
import InkIcon from './InkIcon.vue'

const Atlas = defineAsyncComponent(() => import('./Atlas.vue'))
const props = defineProps({
  archive: Object,
  book: Object,
  focus: String,
  priority: Set,
  memory: Object,
  sourceParagraph: Number,
})
const emit = defineEmits(['place', 'pick', 'origin', 'gallery','comic'])
const locations = computed(() => props.archive.objects.filter((o) => o.kind === 'place'))
const pinned = (o) => Number.isFinite(o.x) && Number.isFinite(o.y)
// Asset keys are stable across renewals of the short-lived file signature.
const drawing = computed(() => props.book.version + '/' + props.archive.map?.split('/')[0])
const mapped = computed(() => !options.pure && props.archive.map && locations.value.some(pinned))
const selected = computed(
  () =>
    locations.value.find((o) => o.id === props.focus) || locations.value.find(pinned) || locations.value[0],
)
const details = computed(() => connections(props.archive, selected.value))
const event = computed(() => details.value.links.find((o) => o.kind === 'event'))
const actor = computed(() =>
  props.archive.objects.find((o) => o.kind === 'person' && event.value?.related.includes(o.id)),
)
const source = computed(() => event.value || selected.value)
const title = computed(() => props.book.chapters?.find((c) => c.id === source.value.at)?.title)
const stage = ref(),
  atlas = ref()
const short = 200
const height = ref(short)
const anchors = ref([short, 356])
const enlarged = computed(() => height.value > (short + anchors.value[1]) / 2)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let observer
onMounted(() => {
  if (!stage.value) return
  observer = new ResizeObserver(() => {
    const h = stage.value?.clientHeight
    if (h) anchors.value = [short, Math.max(short + 90, h - 90)]
  })
  observer.observe(stage.value)
})
onBeforeUnmount(() => observer?.disconnect())
function choose(id) {
  height.value = short
  emit('place', id)
}
watch(
  () => props.focus,
  () => {
    height.value = short
  },
)
function back() {
  if (atlas.value?.closeList()) return true
  if (enlarged.value) {
    height.value = short
    return true
  }
  return false
}
let pendingPoint = props.memory?.drawing ? null : props.sourceParagraph != null && props.focus
function locate(id) {
  if (atlas.value) atlas.value.reveal(id, true)
  else pendingPoint = id
}
function ready() {
  if (pendingPoint) atlas.value.reveal(pendingPoint, true)
  pendingPoint = null
}
defineExpose({ back, locate })
</script>
<template>
  <section v-if="mapped" ref="stage" class="map-stage" :style="{ paddingBottom: short + 'px' }">
    <Atlas
      ref="atlas"
      :key="drawing"
      :drawing="drawing"
      @ready="ready"
      :archive="archive"
      :memory="memory"
      :focus="selected.id"
      :priority="priority"
      @select="choose"
    />
    <FloatingPanel
      v-model:height="height"
      :anchors="anchors"
      :duration="reduced.matches ? 0 : 0.21"
      :content-draggable="false"
      :safe-area-inset-bottom="false"
      class="place-panel"
    >
      <template #header>
        <button
          class="grip"
          :aria-expanded="enlarged"
          :aria-label="(enlarged ? '收起' : '展开') + selected.name"
          @click="height = enlarged ? short : anchors[1]"
        >
          <span>{{ selected.name }}</span>
          <small v-if="!pinned(selected)">未标注</small>
          <InkIcon name="caret-up" :class="{ down: enlarged }" />
        </button>
      </template>
      <div v-if="!enlarged" class="brief" :key="selected.id">
        <div v-if="event" class="row">
          <button class="event" @click="$emit('pick', event.id)">
            <span>{{ event.name }}</span
            ><InkIcon name="caret-right" />
          </button>
          <button v-if="actor" class="actor" @click="$emit('pick', actor.id)">
            <span>{{ actor.name }}</span
            ><InkIcon name="caret-right" />
          </button>
        </div>
        <p>{{ source.text }}</p>
        <div class="row paths">
          <button v-if="source.at" class="source" @click="$emit('origin', source.at)">
            <span>出自〈{{ title || '原作' }}〉</span><InkIcon name="arrow-right" />
          </button>
          <button v-if="details.pictures.length" @click="$emit('gallery', selected.id)">
            <InkIcon name="image" />相关插图
          </button>
          <button v-if="archive.comic?.panels.some(p=>p.links.includes(selected.id))" @click="$emit('comic', selected.id)"><InkIcon name="rows"/>漫画</button>
        </div>
      </div>
      <WorldRecord
        v-else
        inside-map
        @comic="$emit('comic', $event)"
        :entry="selected"
        :archive="archive"
        :book="book"
        :source-paragraph="sourceParagraph"
        @pick="$emit('pick', $event)"
        @gallery="$emit('gallery', $event)"
        @origin="(...args) => $emit('origin', ...args)"
      />
    </FloatingPanel>
  </section>
  <section v-else class="locations">
    <button v-for="o in locations" :key="o.id" @click="$emit('pick', o.id)">
      <span
        ><strong>{{ o.name }}</strong
        ><small>{{ book.chapters?.find((c) => c.id === o.at)?.title || o.text }}</small></span
      ><InkIcon name="caret-right" />
    </button>
  </section>
</template>
<style scoped>
.map-stage {
  overflow: hidden;
  position: relative;
  margin-top: 14px;
  isolation: isolate;
}
.place-panel {
  width: 100%;
  position: absolute;
  z-index: 1;
  border-radius: 0;
  border-top: 1px solid var(--hairline-soft);
  transition-timing-function: var(--ease-paper) !important;
}
.place-panel :deep(.van-floating-panel__content) {
  overscroll-behavior: contain;
}
.grip {
  display: flex;
  justify-content: space-between;
  flex: none;
  align-items: center;
  touch-action: none;
  position: relative;
  padding: 11px 0 0;
  height: 56px;
  width: 100%;
  text-align: left;
}
.grip::before {
  content: '';
  position: absolute;
  height: 3px;
  width: 30px;
  top: 7px;
  left: calc(50% - 15px);
  background: var(--border);
  border-radius: 6px;
}
.grip span {
  flex: 1;
  font-size: 18px;
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.grip svg {
  transition: transform 180ms var(--ease-paper);
}
.grip .down {
  transform: rotate(180deg);
}
.brief button,
.locations button {
  padding: 0;
  font-size: 14px;
}
.brief .event {
  font: 700 18px/1.4 var(--book-type);
}
.brief .actor {
  color: var(--text-secondary);
  max-width: 38%;
}
.brief :is(.event, .actor) {
  min-width: 0;
}
.brief :is(.event, .actor) span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.brief .source {
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
  font-size: 13px;
  color: var(--text-secondary);
}
.source span {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.brief svg,
.locations svg {
  width: 16px;
  height: 16px;
}
.brief p {
  font: 16px/1.75 var(--font-body);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.paths {
  margin-top: 4px;
}
.locations button {
  width: 100%;
  justify-content: space-between;
  text-align: left;
  padding-block: 14px;
  border-bottom: 1px solid var(--hairline-soft);
}
</style>
