<script setup>
import { computed } from 'vue'
import { chapterLabel } from '../public/locations'
const props = defineProps({ book: Object, stopped: String })
defineEmits(['open'])
const contents = computed(() => props.book.rows.map((item, i) => ({
  item, ...chapterLabel(item.title, i + 1)
})))
</script>
<template>
  <ol class="chapters">
    <li v-for="{item, ordinal, name} in contents" :key="item.key">
      <button
        :aria-current="book.last?.key === item.key ? 'location' : undefined"
        :aria-label="item.title"
        @click="$emit('open', item)"
      >
        <span v-if="ordinal" class="ordinal">{{ ordinal }}</span>
        <span class="chapter-name">
          <strong>{{ name }}</strong>
          <small v-if="item.opening && (item.key !== book.last?.key || (stopped && !item.opening.includes(stopped) && !stopped.includes(item.opening)))">{{ item.opening }}</small>
        </span>
        <small v-if="book.last?.key === item.key">{{ item.count.toLocaleString() }} 字</small>
      </button>
    </li>
  </ol>
</template>
<style scoped>
.chapters {
  list-style: none;
  margin: 9px 0 0;
  padding: 0;
}
.chapters button {
  width: 100%;
  padding: 0;
  text-align: left;
  gap: 12px;
  font-variant-numeric: tabular-nums;
  align-items: baseline;
}
.chapter-name {
  flex: 1;
  min-width: 0;
  padding: 13px 0;
}
.chapter-name strong,
.chapter-name small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chapters li + li {
  border-top: 1px solid var(--hairline-soft);
}
.chapters strong {
  display: block;
  font-weight: 510;
  font-size: 16px;
}
.chapter-name small {
  margin-top: 4px;
}
.chapters button > small {
  font-size: 12px;
}
.chapters .ordinal {
  font: 500 21px/1.32 var(--book-type);
  color: var(--text-secondary);
  min-width: 32px;
  text-align: left;
}
.chapters [aria-current] strong {
  font-weight: 680;
}
.chapters [aria-current] .ordinal {
  color: var(--text-primary);
  font-weight: 650;
}
</style>
