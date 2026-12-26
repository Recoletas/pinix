<script setup>
import { useRoute } from 'vue-router'
import InkIcon from '../../shell/ui/InkIcon.vue'

defineProps({ title: String, tabs: Array, active: String, privateWorld: Boolean })
defineEmits(['select', 'switch', 'back', 'search', 'more'])
const route = useRoute()
</script>
<template>
  <header class="world-heading">
    <button v-if="route.path !== '/worlds'" class="return" aria-label="返回" @click="$emit('back')">
      <InkIcon name="caret-left" />
    </button>
    <h1>
      <button aria-label="切换世界" :title="title" @click="$emit('switch')">
        <span>{{ title }}</span
        ><InkIcon name="caret-down" />
      </button>
    </h1>
    <small v-if="privateWorld"><InkIcon name="lock-key" />私人</small>
    <button aria-label="搜索" @click="$emit('search')"><InkIcon name="magnifying-glass" /></button>
    <button aria-label="更多" @click="$emit('more')"><InkIcon name="dots-three" /></button>
  </header>
  <nav v-if="tabs.length > 1" aria-label="世界栏目" class="world-nav">
    <button
      v-for="label in tabs"
      :key="label"
      :aria-pressed="label === active"
      @click="$emit('select', label)"
    >
      {{ label }}
    </button>
    <slot />
  </nav>
</template>
<style scoped>
.world-heading,
.world-nav {
  display: flex;
  align-items: center;
  background: var(--surface-workbench);
}
.world-heading {
  padding: var(--safe-top) calc(var(--gutter) - 10px) 0 var(--gutter);
  min-height: var(--bar-height);
}
/* Mask only the status bar as the book title scrolls under it. */
.world-heading::before {
  content: '';
  position: fixed;
  z-index: 6;
  inset: 0 0 auto;
  height: var(--safe-top);
  background: inherit;
  pointer-events: none;
}
.world-heading h1 {
  flex: 1;
  min-width: 0;
  font: 700 clamp(18px, 5.4vw, 20px)/1.4 var(--book-type);
}
.world-heading h1 button {
  justify-content: flex-start;
  min-height: 48px;
  max-width: 100%;
  padding: 0;
  gap: 6px;
  font: inherit;
}
.world-heading span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.world-heading > button {
  width: 48px;
  min-height: 48px;
  padding: 0;
  flex: none;
}
.world-heading .return {
  margin-left: -14px;
  margin-right: -4px;
}
.world-heading svg {
  width: 23px;
  height: 23px;
}
.world-heading small {
  display: flex;
  align-items: center;
  gap: 2px;
  padding-left: 4px;
  font-size: 12px;
}
.world-heading small svg,
.world-heading h1 svg {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
.world-nav {
  position: sticky;
  top: var(--safe-top);
  z-index: 6;
  padding: 0 var(--gutter);
  border-bottom: 1px solid var(--hairline-soft);
  gap: clamp(6px, calc(7vw - 15px), 16px);
}
.world-nav button {
  position: relative;
  min-height: 48px;
  min-width: 48px;
  justify-content: flex-start;
  padding: 0;
  color: var(--text-secondary);
  font-size: 16px;
  white-space: nowrap;
}
.world-nav [aria-pressed='true'] {
  font-weight: 660;
  color: var(--text-primary);
}
.world-nav button::after {
  content: '';
  position: absolute;
  bottom: 0;
  height: 2px;
  left: 0.3em;
  width: 1.4em;
  background: currentColor;
  transform: scaleX(0);
  transition: transform 0.16s var(--ease-paper);
}
.world-nav [aria-pressed='true']::after {
  transform: scaleX(1);
}
</style>
