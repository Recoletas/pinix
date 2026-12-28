<script setup>
import { computed, ref, onMounted } from 'vue'
import { scenePassages, placeRuns } from '../../services/reading/readingScenes'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ data: Object, entry: Object, chapter: String, memory: Object, plain: Boolean })
const emit = defineEmits(['pick', 'source'])
const groups = computed(() => scenePassages(props.data, props.entry, props.chapter))
const people = ref()
const all = computed(() => groups.value.get(props.memory.person) || groups.value.values().next().value)
const runs = computed(() => (!props.chapter && props.entry?.kind !== 'place' && all.value)
  ? placeRuns(all.value, props.data.chapters)
  : [])
const rows = computed(() => runs.value.find((r) => r.place.id === props.memory.place)?.rows || all.value)
const visible = computed(() => {
  if (runs.value.length <= 5 || props.memory.expanded) return runs.value
  const head = runs.value.slice(0, 5)
  const picked = runs.value.find((r) => r.place.id === props.memory.place)
  if (picked && !head.includes(picked)) head[4] = picked
  return head
})
const index = computed(() => (props.memory.index || 0) % rows.value.length)
const current = computed(() => rows.value?.[index.value])
defineExpose({ citation: computed(() => current.value?.hit) })
const chapterNumber = (c) => c.id === '-1' ? '序' : Number(c.id) + 1 + ' 章'
const links = computed(() => {
  const { stops, route } = current.value
  if (route && !props.plain) return stops
  return stops.filter((o) => o !== props.entry)
})
function step(direction) {
  props.memory.showPassage((index.value + direction + rows.value.length) % rows.value.length)
}
onMounted(() => {
  if (!people.value) return
  const active = people.value.querySelector('[aria-pressed=true]')
  people.value.scrollLeft = active.offsetLeft - people.value.offsetLeft - 8
})
</script>

<template>
  <section v-if="current" class="passages" aria-label="人物与地点">
    <div class="line">
      <h3>{{ current.route ? '行程' : '同段提及' }}</h3>
      <button v-if="current.actor !== entry" class="actor" @click="emit('pick', current.actor.id)">
        <InkIcon name="user" />{{ groups.size > 1 ? '人物线索' : current.actor.name }}{{ current.actor.homonym ? ' · 重名' : '' }}
        <InkIcon name="caret-right" />
      </button>
    </div>
    <nav v-if="groups.size > 1" ref="people" aria-label="按人名查看">
      <button
        v-for="name in groups.keys()"
        :key="name"
        :aria-pressed="current.actor.id === name"
        @click="memory.choosePerson(name)"
      >{{ name }}</button>
    </nav>
    <div v-if="runs.length" class="runs">
      <div v-if="!plain && runs[0].bars.length" class="ruler">
        <small>按地点筛选</small>
        <small>{{ chapterNumber(data.chapters[0]) }}<i />{{ chapterNumber(data.chapters.at(-1)) }}</small>
        <small>原文</small>
      </div>
      <button v-for="r in visible" :key="r.place.id"
        :aria-pressed="memory.place === r.place.id"
        :aria-label="r.place.name + '，' + r.rows.length + ' 处，按地点筛选'"
        @click="memory.choosePlace(memory.place === r.place.id ? '' : r.place.id)">
        <span>{{ r.place.name }}</span>
        <span v-if="!plain && r.bars.length" class="activity" aria-hidden="true">
          <i v-for="(n, i) in r.bars" :key="i" :class="{ blank: !n, gap: n == null }" :style="{ height: (n ? Math.min(17, 6 + n * 3) : 2) + 'px' }" />
        </span>
        <small>{{ r.rows.length }} 处</small>
      </button>
      <button v-if="runs.length > 5" class="more" :aria-expanded="!!memory.expanded" @click="memory.expandPlaces()">
        {{ memory.expanded ? '收起' : '查看全部 ' + runs.length + ' 个地点' }}
        <InkIcon :name="memory.expanded ? 'caret-up' : 'caret-down'" />
      </button>
    </div>
    <div
      v-if="current.route || (!runs.length && entry?.kind !== 'place')"
      class="stops"
      :class="{ route: current.route && !plain }"
      :key="current.hit.offset"
    >
      <button
        v-for="(o, i) in links"
        :key="i"
        :aria-label="o === entry ? o.name : '查看' + o.name"
        :disabled="o === entry"
        @click="emit('pick', o.id)"
      >
        <i v-if="current.route && !plain" />
        <InkIcon v-else-if="!plain" :name="o.kind === 'place' ? 'map-pin' : 'user'" />
        {{ o.name }}
      </button>
    </div>
    <div class="line origin">
      <small>{{ current.title }}</small>
      <template v-if="rows.length > 1">
        <button aria-label="上一处原文" @click="step(-1)"><InkIcon name="caret-left" /></button>
        <small aria-live="polite">{{ index + 1 }} / {{ rows.length }}</small>
        <button aria-label="下一处原文" @click="step(1)"><InkIcon name="caret-right" /></button>
      </template>
    </div>
    <button class="citation" @click="emit('source', current.hit)">
      <span>{{ current.hit.quote }}</span>
      <InkIcon name="arrow-up-right" />
    </button>
    <button v-if="!current.route && runs.length" class="actor" @click="emit('pick', current.stops[0].id)">
      <InkIcon name="map-pin" />{{ current.stops[0].name }}<InkIcon name="caret-right" />
    </button>
  </section>
</template>

<style scoped>
.passages {
  padding: 6px 0 12px;
  border-bottom: 1px solid var(--hairline-soft);
}
.line, .stops, nav {
  display: flex;
  align-items: center;
}
h3 {
  font: 660 18px/1.5 var(--book-type);
  margin: 0 auto 0 0;
}
small, .actor {
  font: 13px/1.5 var(--font-interface);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
button {
  padding: 0;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
}
svg {
  flex: none;
  width: 16px;
  height: 16px;
}
.stops, nav {
  overflow-x: auto;
  scrollbar-width: none;
  gap: 16px;
}
nav button {
  font-size: 14px;
  color: var(--text-secondary);
  flex: none;
}
nav button[aria-pressed=true] {
  color: var(--text-primary);
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 7px;
}
.runs button, .ruler {
  width: 100%;
  justify-content: space-between;
  color: var(--text-secondary);
  gap: 12px;
  font: 15px/1.5 var(--book-type);
  text-align: left;
}
.ruler {
  display: flex;
  margin-top: 12px;
  margin-bottom: 6px;
  font-size: 15px;
}
.runs button.more {
  font: 13px/1.5 var(--font-interface);
  justify-content: center;
  gap: 5px;
}
.ruler small { font-size: 12px }
.ruler small:nth-child(2) { display: flex; align-items: center; flex: 1 0 32%; gap: 5px }
.ruler i { flex: 1; border-top: 1px solid var(--hairline) }
.runs button[aria-pressed=true] {
  color: var(--text-primary);
  font-weight: 680;
}
.runs button > span:first-child, .ruler small:first-child {
  flex: 0 1 min(26vw, 105px);
  min-width: 0;
}
.runs .activity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1 0 32%;
  gap: 1px;
}
.activity i {
  border-radius: 1px;
  background: currentColor;
  flex: 1;
  max-width: 5px;
}
.activity .blank { opacity: 0.25 }
.activity .gap { opacity: 0 }
.runs small:last-child { flex: none; width: 42px; text-align: right }
.origin { margin: 6px 0 0 }
.origin small:first-child {
  flex: 1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.stops button {
  flex: none;
  font: 620 17px/1.6 var(--book-type);
}
.route {
  align-items: stretch;
  gap: 0;
}
.route button {
  position: relative;
  flex: 1 0 30%;
  flex-direction: column;
  padding: 13px 3px;
  justify-content: flex-start;
  opacity: 1;
}
.route i {
  width: 9px;
  height: 9px;
  border: 1.6px solid;
  border-radius: 50%;
  background: var(--surface-workbench);
  z-index: 1;
}
.route button:last-child i {
  background: currentColor;
  box-shadow: 0 0 0 3px var(--surface-workbench), 0 0 0 4px currentColor;
}
.route button::before {
  content: '';
  position: absolute;
  inset: 17px 0 auto;
  border-top: 1px solid var(--text-secondary);
}
.route button:first-child::before { left: 50% }
.route button:last-child::before { right: 50% }
.citation {
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  text-align: left;
  width: 100%;
  font: 16px/1.85 var(--prose);
  padding: 4px 0;
}
.citation svg { margin-top: 7px }
.citation span {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
