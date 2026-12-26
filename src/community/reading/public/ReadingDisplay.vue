<script setup>
import { computed } from 'vue'
import ReadingType from './ReadingType.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import { options, saveOptions } from '../../shell/runtime/theme'

const props = defineProps({ book: Object, chapters: Boolean, typography: Boolean })
const emit = defineEmits(['update'])
const settings = computed(() => props.book || options)
const papers = computed(() => [
  props.book ? ['', '跟随应用'] : ['auto', '跟随系统'],
  ['light', '浅色'],
  ['dark', '深色'],
])
const switches = computed(() => {
  const rows = []
  if (!props.book) rows.push(['bubbles', '段末气泡'])
  rows.push(['nameHints', '提示人名'])
  if (!props.book) rows.push(['pure', '纯文字'])
  if (props.chapters) rows.push(['headings', '按章节阅读'])
  return rows
})
function change(key, value, commit = true) {
  if (props.book) emit('update', key, value)
  else {
    options[key] = value
    if (commit) saveOptions()
  }
}
</script>
<template>
  <div class="reader-display">
    <ReadingType
      v-if="typography"
      :face="settings.face"
      :font="settings.font"
      :leading="settings.leading"
      @update:face="change('face', $event, false)"
      @update:font="change('font', $event, false)"
      @update:leading="change('leading', $event, false)"
      @commit="!book && saveOptions()"
    />
    <div class="papers" role="group" aria-label="外观">
      <button
        type="button"
        v-for="[key, label] in papers"
        :key="key"
        :aria-pressed="settings.theme === key"
        @click="change('theme', key)"
      >
        <span class="swatch" :class="key || 'auto'">
          <InkIcon v-if="settings.theme === key" name="check" />
        </span>
        {{ label }}
      </button>
    </div>
    <label v-for="[key, label] in switches" :key="key" class="ink-toggle">
      <span>{{ label }}<small v-if="key === 'pure'">隐藏插图、地图和人名提示</small></span>
      <input
        type="checkbox"
        :aria-label="label"
        :disabled="key === 'nameHints' && options.pure"
        :checked="settings[key] && !(key === 'nameHints' && options.pure)"
        @change="change(key, $event.target.checked)"
      />
    </label>
  </div>
</template>
<style scoped>
.papers {
  display: grid;
  grid-template-columns: 1.4fr 1fr 1fr;
  gap: 8px;
  padding: 4px 0 18px;
  border-bottom: 1px solid var(--hairline-soft);
  margin-bottom: 6px;
}
.papers button {
  min-height: 48px;
  padding: 5px 3px;
  font-size: 14px;
  color: var(--text-secondary);
  border-radius: 11px;
  background: var(--paper-fold);
  box-shadow: inset 0 0 0 1px transparent;
  transition: box-shadow 160ms var(--ease-paper);
}
.papers button[aria-pressed='true'] {
  font-weight: 580;
  box-shadow: inset 0 0 0 1px currentColor;
}
.swatch {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px var(--hairline-soft);
}
.swatch.dark {
  color: var(--paper-photo);
  background: var(--ink-photo);
}
.swatch.light {
  color: var(--ink-photo);
  background: var(--paper-photo);
}
.swatch.auto {
  background: linear-gradient(90deg, var(--paper-photo) 50%, var(--ink-photo) 50%);
}
.swatch svg {
  width: 14px;
  height: 14px;
}
.auto svg {
  color: var(--paper-photo);
  mix-blend-mode: difference;
}
@media (prefers-reduced-motion: reduce) {
  .papers button {
    transition: none;
  }
}
</style>
