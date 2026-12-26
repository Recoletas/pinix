<script setup>
import { defineAsyncComponent } from 'vue'
import HistoryButtons from './HistoryButtons.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
const ReadingOrigin = defineAsyncComponent(() => import('../../reading/public/ReadingOrigin.vue'))
defineProps({
  isNote: Boolean, fromAssistant: Boolean, fromArchive: Boolean, pastHeading: Boolean, volume: Object,
  title: String, count: Number, state: String, entry: Object, composing: Boolean,
  canUndo: Boolean, canRedo: Boolean,
})
const emit = defineEmits(['back', 'show', 'move'])
</script>
<template>
<header class="writing-bar">
  <button :aria-label="fromAssistant ? '返回原句' : fromArchive ? '返回档案' : '返回写作'" @click="emit('back')"><InkIcon name="caret-left" /></button>
  <component
    :is="isNote ? 'div' : 'button'"
    class="headline"
    :disabled="!entry"
    :aria-label="isNote ? undefined : '章节目录'"
    @click="!isNote && emit('show', 'chapters')"
  >
    <strong>{{ isNote ? '速记' : pastHeading ? title || '未命名章节' : volume?.title }}</strong>
    <small v-if="entry"><span>{{ count.toLocaleString() }} 字</span><span>{{ state }}</span></small>
  </component>
  <ReadingOrigin v-if="isNote && entry?.value.readingOrigin" :origin="entry.value.readingOrigin" />
  <HistoryButtons :can-undo="canUndo" :can-redo="canRedo" :composing="composing" @move="emit('move', $event)" />
  <button
    class="font-tool"
    aria-label="正文排版"
    :disabled="!entry || composing"
    @mousedown.prevent
    @click="emit('show', 'type')"
  >
    <InkIcon name="text-aa" />
  </button>
  <button
    v-if="!isNote"
    class="find-tool"
    aria-label="搜索本书"
    :disabled="!entry || composing"
    @click="emit('show', 'find')"
  >
    <InkIcon name="magnifying-glass" />
  </button>
  <button aria-label="更多" :disabled="!entry || composing" @click="emit('show', 'more')">
    <InkIcon name="dots-three" />
  </button>
</header>
</template>
<style scoped>
.writing-bar {
  display: flex;
  align-items: center;
  flex: none;
  min-height: 48px;
  padding: 0 6px;
  gap: 0;
}
.writing-bar {
  height: 60px;
  border-bottom: 1px solid var(--hairline-soft);
  padding-inline: max(2px, var(--gutter) - 15px);
}
.writing-bar svg {
  width: 23px;
  height: 23px;
}
.writing-bar > button:not(.headline) {
  padding: 0;
  flex: 0 0 48px;
  min-height: 48px;
}
.writing-bar .font-tool svg {
  width: 26px;
  height: 26px;
}
@container manuscript (width < calc(298px + 5.5em)) {
  .writing-bar .find-tool { display: none; }
}
@container manuscript (width < calc(250px + 5.5em)) {
  .writing-bar .font-tool { display: none; }
}
.headline {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: stretch;
  text-align: left;
  gap: 2px;
  container-type: inline-size;
}
.headline strong {
  font-weight: 600;
  line-height: 1.35;
  font-size: 15px;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.writing-bar .headline small {
  display: flex;
  font-size: 12px;
  line-height: 1.45;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.headline small span:first-child {
  text-overflow: ellipsis;
  overflow: hidden;
}
.headline small span + span::before {
  content: '·';
  margin-inline: 4px;
}
@container (width < 84px) {
  .headline small span:first-child, .headline small span + span::before { display: none; }
}
.writing-bar button:disabled,
.writing-bar [aria-disabled='true'] {
  opacity: 0.36;
}
@media (max-height: 480px) {
  .writing-bar {
    height: 50px;
  }
}
</style>
