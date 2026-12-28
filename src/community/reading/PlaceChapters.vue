<script setup>
import { computed, ref } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ chapters: Array, places: Array })
defineEmits(['source', 'pick'])
// A name in a chapter does not say that anyone travelled there. When the
// text gives no bearings, compare literal appearances in read chapters.
const offset = ref(0)
const pages = computed(() =>
  props.chapters.filter((ch) => props.places.some((site) => site.trail.has(ch.id))),
)
const visible = computed(() => {
  const end = pages.value.length - offset.value
  return pages.value.slice(Math.max(0, end - 4), end)
})
const rows = computed(() =>
  props.places
    .map((site) => {
      const visits = visible.value.map((ch) => site.trail.get(ch.id))
      return { site, visits, hits: visits.reduce((sum, v) => sum + (v?.count || 0), 0) }
    })
    .filter((row) => row.hits)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 4),
)
</script>

<template>
  <section v-if="pages.length > 1" class="chapters" aria-label="各章地点提及次数">
    <header>
      <span>按章提及</span>
      <template v-if="pages.length > 4">
        <button aria-label="查看之前的章节" :disabled="offset + 4 >= pages.length" @click="offset += 4">
          <InkIcon name="caret-left" />
        </button>
        <button aria-label="查看之后的章节" :disabled="!offset" @click="offset -= 4">
          <InkIcon name="caret-right" />
        </button>
      </template>
    </header>
    <div class="table" :style="{ '--columns': visible.length }">
      <small>地点</small>
      <small v-for="ch in visible" :key="ch.id" :title="ch.title">
        {{ ch.id === '-1' ? '序' : Number(ch.id) + 1 + ' 章' }}
      </small>
      <template v-for="{ site, visits } in rows" :key="site.id">
        <button class="label" @click="$emit('pick', site.id)">{{ site.name }}</button>
        <template v-for="(v, i) in visits" :key="visible[i].id">
          <button
            v-if="v"
            class="count"
            @click="$emit('source', v.first)"
            :aria-label="visible[i].title + '，' + site.name + '提及 ' + v.count + ' 次，读原文'"
          >
            <span :class="{ repeated: v.count > 1 }">{{ v.count }}</span>
          </button>
          <span v-else aria-hidden="true" class="blank">·</span>
        </template>
      </template>
    </div>
  </section>
</template>

<style scoped>
.chapters {
  margin: 8px 0 18px;
}
header {
  display: flex;
  align-items: center;
  min-height: 44px;
}
header span {
  font: 650 17px/1.5 var(--book-type);
  margin-right: auto;
}
button {
  padding: 0;
  min-height: 44px;
}
header button {
  width: 44px;
}
header svg {
  width: 17px;
  height: 17px;
}
.table {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(var(--columns), minmax(44px, 17%));
  align-items: center;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
small {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 32px;
}
small:first-child,
.label {
  text-align: left;
}
.label {
  display: block;
  padding-right: 4px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font: 500 16px var(--prose);
}
.count span {
  min-width: 26px;
  border-radius: 50%;
  font: 550 13px/26px var(--font-interface);
  background: var(--surface-workbench-muted);
}
.count .repeated {
  color: var(--surface-workbench);
  background: var(--text-primary);
}
.blank {
  color: var(--text-muted);
}
</style>
