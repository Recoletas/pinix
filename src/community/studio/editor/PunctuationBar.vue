<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
defineProps({ composing: Boolean })
defineEmits(['insert'])
const marks = ['，', '。', '“”', '？', '！', '：', '……', '——', '、', '《》', '（）', '「」', '；', '\n']
const names = { '“”': '成对引号', '「」': '直角引号', '（）': '圆括号', '《》': '书名号', '\n': '换段' }
</script>
<template>
  <div class="marks" role="group" aria-label="常用标点">
    <button
      v-for="mark in marks"
      :key="mark"
      :aria-label="names[mark] || mark"
      :aria-disabled="composing"
      @mousedown.prevent
      @click="$emit('insert', mark)"
    >
      <InkIcon v-if="mark === '\n'" name="arrow-bend-down-right" />
      <template v-else>{{ mark }}</template>
    </button>
  </div>
</template>
<style scoped>
.marks {
  display: flex;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: none;
  scroll-snap-type: x mandatory;
  flex: 1;
  container-type: inline-size;
  border-right: 1px solid var(--hairline-soft);
  touch-action: pan-x;
}
.marks::-webkit-scrollbar {
  display: none;
}
.marks button {
  min-height: 48px;
  scroll-snap-align: start;
  flex: 0 0 25%;
  padding: 0;
  white-space: nowrap;
  line-height: 1;
  font: 530 20px/1 var(--prose);
  border-radius: 8px;
}
.marks svg { transform: scaleX(-1); }
.marks button:active { background: var(--paper-fold); }
.marks button:nth-child(-n + 2) {
  text-indent: 0.4em;
}
@container (min-width: 240px) {
  .marks button {
    flex-basis: 20%;
  }
}
@container (min-width: 288px) {
  .marks button {
    flex-basis: calc(100% / 6);
  }
}
@container (min-width: 336px) {
  .marks button {
    flex-basis: calc(100% / 7);
  }
}
@container (min-width: 384px) {
  .marks button {
    flex-basis: 12.5%;
  }
}
.marks [aria-disabled="true"] { opacity: 0.36; }
</style>
