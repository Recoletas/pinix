<script setup>
import { ref, watch } from 'vue'
import InkIcon from './InkIcon.vue'
import { back, menu } from './state'

const props = defineProps({
  row: Object,
  title: String,
  heading: HTMLElement,
  peek: Boolean,
  hidden: Boolean,
})
defineEmits(['open', 'resume', 'world'])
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
  <header
    ref="bar"
    class="bar reading-bar"
    :class="{ scrolled: inChapter, hidden: hidden && !peek }"
    :inert="hidden && !peek"
  >
    <button @click="back(row ? '/world/' + row.world : '/')" aria-label="返回">
      <InkIcon name="caret-left-bold" />
    </button>
    <template v-if="row">
      <button v-if="peek" class="spacer resume" @click="$emit('resume')">从这里读</button>
      <router-link v-else class="spacer" :to="'/world/' + row.world" :aria-label="row.worldTitle">
        <span>{{ row.worldTitle }}</span>
        <span v-if="inChapter && title !== row.worldTitle" class="chapter-name">{{ title }}</span>
      </router-link>
      <button @click="menu(row)" aria-label="更多"><InkIcon name="dots-three" /></button>
    </template>
  </header>
  <div v-if="row" class="leaf">
    <slot />
    <nav
      class="reading-tools glass"
      aria-label="阅读工具"
      :class="{ hidden: hidden && !peek }"
      :inert="hidden && !peek"
    >
      <button
        v-if="row.chapters.length > 1 || row.versions.length > 1"
        @click="$emit('open', 'chapters')"
        aria-label="目录"
      >
        <InkIcon name="list-bullets" />目录
      </button>
      <button v-if="row.references?.objects.length" aria-label="本章世界" @click="$emit('world')">
        <InkIcon name="compass" />世界
      </button>
      <button @click="$emit('open', 'text')" aria-label="阅读设置"><InkIcon name="text-aa" />排版</button>
    </nav>
  </div>
</template>
<style scoped>
.reading-bar {
  color: var(--text-primary);
  transition: transform 175ms var(--ease-paper);
}
.leaf {
  display: flow-root;
}
.reading-tools {
  position: sticky;
  bottom: calc(10px + var(--safe-bottom));
  z-index: 5;
  display: flex;
  width: fit-content;
  max-width: calc(100% - 24px);
  margin: 12px auto 0;
  border-radius: 28px;
  padding: 2px 5px;
  transition:
    transform 175ms var(--ease-paper),
    opacity 135ms ease-out;
}
.reading-tools button {
  gap: 7px;
  padding: 0 clamp(9px, 4vw, 19px);
  font-size: 14px;
  font-weight: 540;
  white-space: nowrap;
  border-radius: 24px;
}
.reading-tools button:active {
  background: var(--accent-light);
}
.reading-tools svg {
  width: 21px;
  height: 21px;
}
.reading-tools.hidden {
  transform: translateY(8px);
  opacity: 0;
  pointer-events: none;
}
.reading-bar.hidden {
  transform: translateY(-105%);
}
.reading-bar .resume {
  color: var(--text-primary);
  font-weight: 600;
  justify-content: flex-start;
}
.reading-bar.scrolled {
  box-shadow: 0 1px var(--hairline-soft);
}
.reading-bar .spacer {
  display: flex;
  min-width: 0;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  font-weight: 550;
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
