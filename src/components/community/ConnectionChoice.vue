<script setup>
import InkIcon from '../../community/InkIcon.vue'
import { ref } from 'vue'
const props = defineProps({ label: String, items: Object })
const value = defineModel()
const menu = ref()
function choose(id) {
  value.value = id
  menu.value.open = false
  menu.value.querySelector('summary').focus({ preventScroll: true })
}
</script>
<template>
  <details ref="menu" class="choice">
    <summary :aria-label="label">
      <span>{{ props.items[value] || '请重新选择' }}</span
      ><InkIcon name="caret-down" :size="15" />
    </summary>
    <button
      type="button"
      v-for="(name, id) in items"
      :key="id"
      :aria-pressed="value === id"
      @click="choose(id)"
    >
      {{ name }} <InkIcon name="check" v-if="value === id" :size="15" />
    </button>
  </details>
</template>
<style scoped>
.choice {
  flex: 1 1 8em;
  min-width: 0;
  max-height: 260px;
  overflow: auto;
  overscroll-behavior: contain;
}
.choice summary,
.choice button {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  list-style: none;
  cursor: pointer;
  text-align: left;
  color: var(--text-secondary);
  background: none;
  padding: 0 4px;
  min-height: 2.6em;
  border: none;
  font: inherit;
}
.choice summary span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.choice button[aria-pressed='true'] {
  color: var(--accent);
}
.choice[open] {
  background: var(--surface-workbench);
  padding-inline: 6px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px var(--border);
}
.choice svg {
  flex-shrink: 0;
}
@media (pointer: coarse) {
  .choice summary,
  .choice button {
    min-height: 44px;
  }
}
</style>
