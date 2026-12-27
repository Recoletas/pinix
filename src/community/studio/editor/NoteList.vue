<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { displayDate } from '../public/locations'

defineProps({ notes: Array, bookTitles: Map })
defineEmits(['open', 'options'])
const preview = (item) => item.preview || item.title || (item.images.length ? '图片速记' : '未命名')
</script>

<template>
  <ul v-if="notes.length" class="notes">
    <li v-for="item in notes" :key="item.key" class="writing-item">
      <button class="pick" :aria-label="preview(item)" @click="$emit('open', item)">
        <span class="note-text">{{ preview(item) }}</span>
        <small>
          <time :datetime="item.updatedAt">{{ displayDate(item) }}</time>
          <span v-if="bookTitles.has(item.ideaBookId)">{{ bookTitles.get(item.ideaBookId) }}</span>
          <span v-if="item.images.length"><InkIcon name="images" /> {{ item.images.length }} 张参考图</span>
        </small>
      </button>
      <button :aria-label="'管理' + (item.title || '速记')" @click="$emit('options', item)">
        <InkIcon name="dots-three" />
      </button>
    </li>
  </ul>
  <div v-else class="empty-notes">
    <p>还没有速记</p>
    <small>点「记一句」存下灵感，写作时可以插入正文。</small>
    <div class="writing-river" aria-hidden="true" />
  </div>
</template>

<style scoped>
.notes {
  list-style: none;
  margin: 0;
  padding: 0 0 18px;
}
.notes li:first-child {
  border-top: 0;
}
.notes .writing-item .pick {
  gap: 9px;
  padding-block: 19px;
}
.notes .pick .note-text {
  -webkit-line-clamp: 3;
  font: 480 18px/1.75 var(--prose);
  line-break: strict;
  text-spacing-trim: trim-start;
}
.notes small {
  display: flex;
  align-items: center;
  max-width: 100%;
  gap: 12px;
  font-size: 12px;
  white-space: nowrap;
}
.notes .pick small span {
  display: block;
  text-overflow: ellipsis;
}
.notes small span:last-child:has(svg) {
  flex: none;
}
.empty-notes {
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
  height: 100%;
  padding-top: 13svh;
}
.empty-notes p {
  font: 670 23px/1.6 var(--book-type);
}
.empty-notes small {
  margin: 8px 0 20px;
}
@media (max-height: 520px) {
  .empty-notes {
    padding-top: 0;
  }
}
</style>
