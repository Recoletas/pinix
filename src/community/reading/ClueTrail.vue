<script setup>
import { computed, ref, onMounted } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ entry: Object, chapters: Array })
defineEmits(['source', 'range'])
const strip = ref()
onMounted(() => {
  if (strip.value) strip.value.scrollLeft = strip.value.scrollWidth
})
const selected = ref('')
const current = computed(() => props.entry.trail.get(selected.value) || props.entry)
const marks = computed(() =>
  props.chapters.map((c) => ({ ...c, count: props.entry.trail.get(c.id)?.count || 0 }))
)
const max = computed(() => Math.max(1, ...marks.value.map((c) => c.count)))
const evidence = computed(() => {
  const { first, last } = current.value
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
    <nav ref="strip" v-if="chapters.length > 1" aria-label="按章查看提及次数">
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
      v-if="selected && selected !== chapters.at(-1).id"
      @click="$emit('range', chapters.find((c) => c.id === selected).end)"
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
nav {
  display: flex;
  overflow: auto;
  gap: 2px;
  color: var(--text-muted);
  align-items: center;
  padding: 8px 0;
  scrollbar-width: none;
}
nav button {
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
nav button[aria-pressed='true'] {
  background: var(--paper-fold);
  color: var(--text-primary);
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
