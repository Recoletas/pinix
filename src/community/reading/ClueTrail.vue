<script setup>
import { computed, ref, onMounted } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import PassageTrail from './PassageTrail.vue'

const props = defineProps({ entry: Object, data: Object, memory: Object, plain: Boolean })
defineEmits(['source', 'range', 'pick'])
const strip = ref()
const passages = ref()
onMounted(() => {
  const el = strip.value
  if (!el) return
  const last = [...el.querySelectorAll('button:enabled')].at(-1)
  el.scrollLeft = props.memory.left ?? (last.offsetLeft - el.offsetLeft + (last.offsetWidth - el.clientWidth) / 2)
})
const selected = computed({
  get: () => props.memory.chapter || '',
  set(chapter) {
    props.memory.setChapter(chapter)
  },
})
const current = computed(() => props.entry.trail.get(selected.value) || props.entry)
const marks = computed(() =>
  props.data.chapters.map((c) => ({ ...c, count: props.entry.trail.get(c.id)?.count || 0 }))
)
const max = computed(() => Math.max(1, ...marks.value.map((c) => c.count)))
const evidence = computed(() => {
  const { first, last } = current.value
  const shown = passages.value?.citation
  const covers = (hit) => shown && shown.offset <= hit.offset && shown.end >= hit.end
  if (covers(first) && covers(last)) return []
  if (covers(first) || covers(last)) {
    // A neighbouring sentence can still appear in the context window.
    // Keep the unquoted occurrence, including its original book offset.
    if (covers(first)) {
      const tail = last.offset - shown.end
      return [['最近', { ...last, before: tail ? last.before.slice(-tail) : '' }]]
    }
    return [['初见', { ...first, after: first.after.slice(0, shown.offset - first.end) }]]
  }
  if (first !== last && first.after.startsWith(last.word, last.offset - first.end))
    return [['同段', { ...first, after: first.after.slice(0, last.offset - first.end) + last.word + last.after }]]
  return first === last
    ? [['原句', first]]
    : [
        ['初见', first],
        ['最近', last],
      ]
})
</script>
<template>
  <div class="trail">
    <div class="row caption">
      <span>{{ selected ? '本章提及' : '提及' }} {{ current.count }} 次</span>
      <button v-if="selected" @click="selected = ''">看全部</button>
      <small v-else-if="marks.some((c) => c.gap)">断开处有未读片段</small>
    </div>
    <nav ref="strip" v-if="data.chapters.length > 1" aria-label="按章查看提及次数"
      @scroll.passive="memory.scrollChapters($event.target.scrollLeft)">
      <template v-for="c in marks" :key="c.id">
        <span v-if="c.gap" aria-label="跳过未读部分">···</span>
        <button
          :aria-label="c.title + '，提及 ' + c.count + ' 次'"
          :aria-pressed="c.id === selected"
          :disabled="!c.count"
          @click="selected = selected === c.id ? '' : c.id"
        >
          <i :style="{ height: Math.round((24 * c.count) / max) + 2 + 'px' }"></i>
          <small>{{ c.id === '-1' ? '序' : Number(c.id) + 1 }}</small>
        </button>
      </template>
    </nav>
    <PassageTrail
      v-if="entry.kind !== 'concept'"
      ref="passages"
      :entry="entry" :chapter="selected" :data="data" :memory="memory" :plain="plain"
      @source="$emit('source', $event)" @pick="$emit('pick', $event)"
    />
    <button v-for="[label, hit] in evidence" :key="hit.offset" class="line" @click="$emit('source', hit)">
      <span class="row caption"
        ><b>{{ label }}</b
        ><span class="spacer">{{ hit.title }}</span
        ><InkIcon name="arrow-up-right"
      /></span>
      <span
        >{{ hit.before }}<mark>{{ hit.word }}</mark
        >{{ hit.after }}</span
      >
    </button>
    <button
      class="earlier"
      v-if="selected && selected !== data.chapters.at(-1).id"
      @click="$emit('range', data.chapters.find((c) => c.id === selected).end)"
    >
      回看至本章<InkIcon name="clock-counter-clockwise" />
    </button>
  </div>
</template>
<style scoped>
.caption,
.earlier {
  font: 13px/1.55 var(--font-interface);
  color: var(--text-secondary);
  min-height: 34px;
}
.caption small {
  font-size: 12px;
}
.caption b {
  color: var(--text-primary);
  flex: none;
}
.caption svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.caption .spacer {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.trail > nav {
  display: flex;
  overflow: auto;
  gap: 2px;
  color: var(--text-muted);
  align-items: center;
  padding: 8px 0;
  scrollbar-width: none;
}
.trail > nav button {
  flex: 0 0 44px;
  height: 55px;
  flex-direction: column;
  justify-content: flex-end;
  gap: 3px;
  border-radius: 5px;
}
nav i {
  width: 13px;
  background: currentColor;
  border-radius: 2px 2px 0 0;
}
nav small {
  font: 11px/18px var(--font-interface);
  font-variant-numeric: tabular-nums;
}
nav button:enabled {
  color: var(--text-primary);
}
nav button[aria-pressed='true'] {
  background: var(--paper-fold);
}
.line {
  width: 100%;
  display: block;
  padding: 10px 0 16px;
  text-align: left;
  border-top: 1px solid var(--hairline-soft);
  font: 460 17px/1.86 var(--book-type);
  overflow-wrap: anywhere;
}
mark {
  background: none;
  color: inherit;
  font-weight: 720;
  border-bottom: 1px solid currentColor;
}
.earlier {
  min-height: 44px;
  margin: auto;
  gap: 6px;
}
</style>
