<script setup>
import { computed, ref, watch } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import { options } from '../shell/runtime/theme'
import ReadingMap from './ReadingMap.vue'
import PlaceChapters from './PlaceChapters.vue'
import PassageTrail from './PassageTrail.vue'
const props = defineProps({ mode: String, data: Object, scenes: Object, memory: Object })
defineEmits(['pick', 'source'])
const limit = ref(6)
const map = ref()
defineExpose({ back: () => map.value?.back() })
watch(
  () => props.mode,
  () => {
    limit.value = 6
  },
)
const chronicle = computed(() => props.mode === '纪事')
const rows = computed(() => {
  if (chronicle.value)
    return props.scenes.history.map((page) => ({
      id: page.id,
      title: page.title,
      gap: page.gap,
      items: page.entries.length ? page.entries : [{ hit: page.points[0].first }],
      names: page.points.slice(0, 3).map((visit) => visit.first.word),
    }))
  if (props.mode === '地点')
    return props.scenes.places.map((place) => ({
      id: place.id,
      title: place.name,
      trail: place.trail.size,
      count: place.count,
    }))
  return props.scenes.settings.map(({ hit, change }) => ({
    id: change?.id || hit.offset,
    title: props.data.chapters.find((ch) => hit.offset >= ch.start && hit.offset < ch.end)?.title,
    items: [{ hit, change }],
  }))
})
function label(change) {
  if (change.status !== '明示') return change.status
  if (change.confirmed) return '已确认'
  return '待核对'
}
</script>
<template>
  <ReadingMap
    v-if="mode === '地点' && data.sites.size && !options.pure"
    ref="map"
    :sites="data.sites"
    :memory="memory"
    @source="$emit('source', $event)"
    @pick="$emit('pick', $event)"
  />
  <PassageTrail
    v-if="mode === '地点'" :data="data" :memory="memory" :plain="options.pure"
    @source="$emit('source', $event)" @pick="$emit('pick', $event)"
  />
  <PlaceChapters
    v-if="mode === '地点' && !data.sites.size && !options.pure && scenes.places.length > 1 && data.chapters.length > 1"
    :key="data.chapters.at(-1).end"
    :chapters="data.chapters"
    :places="scenes.places"
    @source="$emit('source', $event)"
    @pick="$emit('pick', $event)"
  />
  <div class="log" :class="{ dated: chronicle, places: mode === '地点' }">
    <article v-for="row in rows.slice(0, limit)" :key="row.id" :class="{ gap: row.gap }">
      <button v-if="row.trail" class="place" @click="$emit('pick', row.id)">
        <strong>{{ row.title }}</strong
        ><small>{{ row.trail }} 章 · {{ row.count }} 次</small><InkIcon name="caret-right" />
      </button>
      <h3 v-else>{{ row.title }}</h3>
      <button
        v-for="{ hit, change } in row.items"
        :key="change?.id || hit.offset"
        class="source"
        @click="$emit('source', hit)"
      >
        <small v-if="change"
          >{{ label(change) }} · {{ change.subject }}{{ change.action }}{{ change.object
          }}{{ change.item }}</small
        >
        <span>{{ hit.quote || hit.before + hit.word + hit.after }}</span
        ><InkIcon name="arrow-up-right" />
      </button>
      <div v-if="row.names?.length" class="names">
        <button v-for="name in row.names" :key="name" @click="$emit('pick', name)">{{ name }}</button>
      </div>
      <small v-if="row.gap && chronicle">此处有未读片段</small>
    </article>
    <button class="more" v-if="rows.length > limit" @click="limit += 8">
      查看更多<InkIcon name="caret-down" />
    </button>
  </div>
</template>
<style scoped>
.log {
  margin-block: 10px;
}
article {
  padding-block: 15px;
  border-top: 1px solid var(--hairline-soft);
}
.dated article {
  margin-left: 6px;
  position: relative;
  border: none;
  padding: 3px 0 22px 19px;
}
.dated article::before {
  content: '';
  position: absolute;
  left: -3px;
  top: 14px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-secondary);
}
.dated article:not(:last-of-type, .gap)::after {
  content: '';
  position: absolute;
  left: 0;
  top: 25px;
  bottom: -10px;
  border-left: 1px solid var(--hairline);
}
.log svg {
  width: 16px;
  height: 16px;
  flex: none;
  color: var(--text-secondary);
}
.log :is(h3, strong) {
  margin: 0;
  font: 700 18px/1.55 var(--book-type);
  text-align: left;
}
.place,
.source {
  width: 100%;
  padding: 0;
  gap: 6px;
}
.place strong {
  flex: 1;
}
.places article {
  padding-block: 4px;
}
.places .place {
  min-height: 48px;
}
.source {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  text-align: left;
  padding-block: 8px;
  font: 16px/1.85 var(--prose);
  overflow-wrap: anywhere;
}
.source small {
  grid-column: 1 / -1;
}
.source svg {
  align-self: start;
  margin-top: 0.45em;
}
.log:not(.dated) article:first-child {
  border: 0;
  padding-top: 6px;
}
.log small {
  display: block;
  color: var(--text-secondary);
  font: 13px/1.7 var(--font-interface);
}
.names {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}
.names button {
  font-size: 14px;
  padding: 0;
  color: var(--text-secondary);
}
.more {
  margin: auto;
  gap: 6px;
}
</style>
