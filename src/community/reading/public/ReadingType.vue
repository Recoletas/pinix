<script setup>
import { toRef } from 'vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const face = defineModel('face', { type: String, default: 'serif' })
const font = defineModel('font', { type: Number, required: true })
const leading = defineModel('leading', { type: Number, required: true })
const emit = defineEmits(['commit'])
const props = defineProps({ novel: Object })
const scales = [
  { title: '字号', model: font, min: 15, max: 28, step: 1 },
  { title: '行距', model: leading, min: 1.4, max: 2.4, step: 0.05 },
]
if (props.novel) scales.push(
  { title: '段距', model: toRef(props.novel, 'paragraphGap'), min: 0, max: 2, step: .1, unit: ' 字' },
  { title: '字距', model: toRef(props.novel, 'tracking'), min: 0, max: 15, step: 1, unit: '%' },
)
function stepBy(scale, direction) {
  const value = scale.model.value + scale.step * direction
  scale.model.value = Math.min(scale.max, Math.max(scale.min, Number(value.toFixed(2))))
  emit('commit')
}
</script>
<template>
  <div class="typeset">
    <div class="faces" role="group" aria-label="字体">
      <label
        v-for="[id, label] in [
          ['serif', '宋体'],
          ['sans', '黑体'],
        ]"
        :key="id"
      >
        <input type="radio" v-model="face" :value="id" @change="emit('commit')" />
        {{ label }}
      </label>
    </div>
    <div v-for="scale in scales" :key="scale.title" class="measure">
      <span
        >{{ scale.title }}<small>{{ scale.model.value }}{{ scale.unit }}</small></span
      >
      <button
        type="button"
        :aria-label="'减小' + scale.title"
        :disabled="scale.model.value <= scale.min"
        @click="stepBy(scale, -1)"
      >
        <InkIcon name="minus" />
      </button>
      <input
        v-model.number="scale.model.value"
        type="range"
        :aria-label="scale.title"
        :min="scale.min"
        :max="scale.max"
        :step="scale.step"
        :style="{ '--fill': ((scale.model.value - scale.min) / (scale.max - scale.min)) * 100 + '%' }"
        @change="emit('commit')"
      />
      <button
        type="button"
        :aria-label="'增大' + scale.title"
        :disabled="scale.model.value >= scale.max"
        @click="stepBy(scale, 1)"
      >
        <InkIcon name="plus" />
      </button>
    </div>
  </div>
</template>
<style scoped>
.faces {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--paper-fold);
  border-radius: 12px;
  padding: 3px;
  margin-bottom: 8px;
}
.faces label {
  display: grid;
  place-items: center;
  min-height: 44px;
  border-radius: 9px;
  cursor: pointer;
  font-size: 16px;
  position: relative;
  transition:
    color 140ms,
    background 140ms;
}
.faces label:first-child {
  font: 650 17px/1.2 var(--book-type);
}
.faces label:has(:checked) {
  background: var(--surface-workbench);
  color: var(--text-primary);
  box-shadow:
    0 0 0 1px var(--hairline-soft),
    0 2px 5px var(--hairline-soft);
}
.faces label:has(:focus-visible) {
  outline: 2px solid var(--accent);
}
.faces input {
  position: absolute;
  opacity: 0;
}
.measure {
  display: grid;
  grid-template-columns: max(82px, 5em) 48px minmax(0, 1fr) 48px;
  align-items: center;
}
.measure span {
  display: flex;
  gap: 8px;
  white-space: nowrap;
  align-items: baseline;
  font-weight: 510;
}
.measure small {
  font: 400 13px var(--font-interface);
  font-variant-numeric: tabular-nums;
}
.measure button {
  height: 48px;
}
.measure svg {
  width: 18px;
  height: 18px;
}
.measure input {
  width: 100%;
  height: 48px;
  padding: 0;
  margin: 0;
  min-width: 0;
  appearance: none;
  accent-color: var(--accent);
  cursor: pointer;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--hairline-soft) var(--fill)) center /
    100% 3px no-repeat;
}
.measure input::-webkit-slider-thumb {
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--surface-workbench);
}
.measure input::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid var(--surface-workbench);
}
</style>
