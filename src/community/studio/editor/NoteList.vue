<script setup>
import { ref, watch } from 'vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { displayDate } from '../public/locations'

const props = defineProps({ notes: Array, bookTitles: Map, tiles: Boolean })
defineEmits(['open', 'options'])
const preview = (item) => item.preview || item.title || (item.images.length ? '图片速记' : '未命名')
const grid = ref()

// Keep chronological DOM and keyboard order while filling the shorter column first.
watch([grid, () => props.tiles, () => props.notes], ([list, tiles], _, cleanup) => {
  if (!list || !tiles) return
  function fit(node, height) {
    node.parentElement.style.gridRowEnd = 'span ' + Math.ceil((height + 12) / 4)
  }
  const layout = new ResizeObserver(entries => {
    for (const entry of entries) fit(entry.target, entry.borderBoxSize[0].blockSize)
  })
  // Batch the first measurements before the parent restores the notebook scroll position.
  const cards = [...list.querySelectorAll('.pick')]
  const heights = cards.map(node => node.offsetHeight)
  cards.forEach((node, i) => {
    fit(node, heights[i])
    layout.observe(node, { box: 'border-box' })
  })
  cleanup(() => layout.disconnect())
}, { flush: 'post' })
</script>

<template>
  <ul v-if="notes.length" ref="grid" class="notes" :class="{ tiles }">
    <li v-for="item in notes" :key="item.key">
      <button class="pick" :aria-label="preview(item)" @click="$emit('open', item)">
        <span class="note-text">{{ preview(item) }}</span>
        <span v-if="bookTitles.has(item.ideaBookId)" class="source">
          <InkIcon name="book-open" />{{ bookTitles.get(item.ideaBookId) }}
        </span>
        <small>
          <time :datetime="item.updatedAt">{{ displayDate(item) }}</time>
          <span v-if="item.images.length"><InkIcon name="images" /> {{ item.images.length }}</span>
        </small>
      </button>
      <button class="options" :aria-label="'管理' + (item.title || '速记')" @click="$emit('options', item)">
        <InkIcon name="dots-three" />
      </button>
    </li>
  </ul>
  <p v-else class="muted notes-empty">还没有速记</p>
</template>

<style scoped>
.notes {
  list-style: none;
  padding: 0 0 94px;
  margin: 0;
}
.notes li { position: relative; min-width: 0; }
.notes:not(.tiles) li + li { border-top: 1px solid var(--hairline-soft); }
.notes .pick {
  width: 100%;
  display: block;
  text-align: left;
  padding: 18px 0 13px;
}
.note-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
  overflow-wrap: anywhere;
  line-break: strict;
  white-space: pre-line;
  font: 16px/1.8 var(--prose);
  color: var(--text-secondary);
}
.note-text::first-line {
  color: var(--text-primary);
  font-weight: 680;
}
.notes small, .source {
  font: 12px/1.5 var(--font-interface);
  font-variant-numeric: tabular-nums;
}
.notes small {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding-left: 32px;
  justify-content: flex-end;
  flex-wrap: wrap;
}
.notes .pick svg { width: 14px; height: 14px; vertical-align: middle; }
.source {
  display: block;
  margin-top: 9px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.source svg { margin-right: 5px; }
.options {
  position: absolute;
  bottom: 0;
  left: -10px;
  color: var(--text-secondary);
}
.tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 12px;
  grid-auto-rows: 4px;
  margin-top: 16px;
}
.tiles li { align-self: start; }
.tiles .pick {
  padding: 15px 15px 13px;
  background: var(--paper-fold);
  border-radius: 15px;
}
.tiles .note-text { -webkit-line-clamp: 7; }
.tiles .options { left: 0; }
.notes-empty { padding-block: 15svh; text-align: center; font: 18px var(--book-type); }
</style>
