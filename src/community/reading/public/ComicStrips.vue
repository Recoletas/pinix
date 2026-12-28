<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'

defineProps({ panels: Array, selected: String, editable: Boolean })
defineEmits(['pick'])
</script>
<template>
  <div class="ink-strips">
    <figure v-for="(p, i) of panels" :key="p.id" :data-frame="p.id" :class="{ selected: p.id === selected }">
      <button
        type="button"
        :aria-label="(editable ? '编辑第' : '查看第') + (i + 1) + '格' +
          ($slots.source ? '原文 · 第 ' + (p.paragraph + 1) + ' 段' : '')"
        :aria-current="p.id === selected ? 'location' : undefined"
        @click="$emit('pick', p.id)"
      >
        <span class="frame" :class="{ crop: p.crop }">
          <img
            v-if="p.url"
            :src="p.url"
            :alt="p.visual || '第' + (i + 1) + '格'"
            :style="{ 'object-position': p.crop }"
          />
          <span v-else><InkIcon v-if="!p.visual" name="image" />{{ p.visual || '选图' }}</span>
        </span>
        <span class="words" v-if="p.caption || p.dialogue?.length || editable || $slots.source">
          <span class="number" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
          <span class="type">
            <span v-if="p.caption" class="caption">{{ p.caption }}</span>
            <span v-for="(line, j) in p.dialogue" :key="j" class="speech"
              ><b v-if="line.speaker">{{ line.speaker }}</b
              >{{ line.text }}</span
            >
          </span>
          <slot name="source" :panel="p" />
          <InkIcon v-if="editable" name="pencil-line" />
        </span>
      </button>
      <slot name="references" :panel="p" />
    </figure>
  </div>
</template>
<style scoped>
.ink-strips {
  display: grid;
  gap: 20px;
  min-width: 0;
}
.ink-strips figure {
  margin: 0;
  min-width: 0;
  scroll-margin: 18px;
}
.ink-strips figure > button {
  display: block;
  padding: 0;
  width: 100%;
  text-align: left;
  color: inherit;
  height: auto;
}
.frame {
  display: grid;
  place-items: center;
  min-height: 90px;
  overflow: hidden;
  background: var(--surface-workbench-muted);
  border-radius: 3px;
}
.frame img {
  display: block;
  width: 100%;
  height: auto;
}
.frame.crop img {
  aspect-ratio: 2;
  object-fit: cover;
}
.frame > span {
  min-height: 125px;
  max-width: 100%;
  padding: 18px;
  color: var(--text-secondary);
  font: 16px/1.8 var(--prose);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  overflow-wrap: anywhere;
}
.words {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  padding: 10px 0 0;
  min-height: 44px;
}
.words svg {
  margin: 4px 0 0;
  width: 18px;
  height: 18px;
  color: var(--text-secondary);
}
.type {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 3px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 17px/1.8 var(--prose);
}
.number {
  color: var(--text-secondary);
  font:
    16px/1.8 Georgia,
    serif;
  font-variant-numeric: tabular-nums;
}
.selected .number {
  color: var(--text-primary);
  border-bottom: 2px solid currentColor;
}
.caption {
  color: var(--text-secondary);
  font:
    14px/1.8 system-ui,
    sans-serif;
  text-wrap: balance;
}
.speech {
  text-wrap: pretty;
  line-break: strict;
}
.speech b {
  font:
    500 13px/1.6 system-ui,
    sans-serif;
  color: var(--text-secondary);
  margin-right: 10px;
}
</style>
