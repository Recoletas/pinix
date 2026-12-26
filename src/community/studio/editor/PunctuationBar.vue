<script setup>
defineProps({ composing: Boolean })
defineEmits(['insert'])
const marks = ['，', '。', '“”', '？', '！', '：', '……', '——']
</script>
<template>
  <div class="marks" role="group" aria-label="常用标点">
    <button
      v-for="mark in marks"
      :key="mark"
      :aria-label="mark === '“”' ? '成对引号' : mark"
      :aria-disabled="composing"
      @mousedown.prevent
      @click="$emit('insert', mark)"
    >
      {{ mark }}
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
  font: 500 19px/1 var(--font-body);
}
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
