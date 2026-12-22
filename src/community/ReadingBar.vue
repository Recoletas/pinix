<script setup>
import { ref, watch } from 'vue'
import { BookOpenText, ChevronLeft, Ellipsis, Type } from 'lucide-vue-next'
import { circleLink } from '../../community/fandoms.mjs'
import { back, menu } from './state'

const props = defineProps({ row: Object, title: String, heading: HTMLElement })
defineEmits(['open'])
const bar = ref(null)
const inChapter = ref(false)
watch(
  () => props.heading,
  (el, _, cleanup) => {
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        inChapter.value = !entry.isIntersecting
      },
      { rootMargin: '-' + bar.value.offsetHeight + 'px 0px 0px' },
    )
    observer.observe(el)
    cleanup(() => observer.disconnect())
  },
)
</script>
<template>
  <header ref="bar" class="bar reading-bar" :class="{ scrolled: inChapter }">
    <button @click="back(row ? '/world/' + row.world : '/')" aria-label="返回"><ChevronLeft /></button>
    <template v-if="row">
      <router-link v-if="!inChapter && row.fandoms?.length" class="spacer" :to="circleLink(row.fandoms[0])">
        <span>{{ row.fandoms[0] }} · 同人圈</span>
      </router-link>
      <router-link v-else class="spacer" :to="'/world/' + row.world" :aria-label="row.worldTitle">
        <span>{{ row.worldTitle }}</span>
        <span v-if="inChapter && title !== row.worldTitle" class="chapter-name">{{ title }}</span>
      </router-link>
      <button
        v-if="row.chapters.length > 1 || row.versions.length > 1"
        @click="$emit('open', 'chapters')"
        aria-label="目录"
      >
        <BookOpenText />
      </button>
      <button @click="$emit('open', 'text')" aria-label="阅读设置"><Type /></button>
      <button @click="menu(row)" aria-label="更多"><Ellipsis /></button>
    </template>
  </header>
</template>
<style scoped>
.reading-bar {
  color: var(--text-secondary);
}
.reading-bar.scrolled {
  box-shadow: 0 1px var(--hairline-soft);
}
.reading-bar .spacer {
  display: flex;
  min-width: 0;
  min-height: 44px;
  align-items: center;
  font-size: 14px;
}
.reading-bar .spacer span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.reading-bar .chapter-name {
  color: var(--text-primary);
  margin-left: 10px;
  padding-left: 10px;
  border-left: 1px solid var(--border);
  line-height: 1.25;
}
@media (max-width: 360px) {
  .reading-bar .spacer {
    font-size: 13px;
  }
  .reading-bar .chapter-name {
    margin-left: 6px;
    padding-left: 6px;
  }
}
</style>
