<script setup>
import { computed } from 'vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ base: Object, selected: Array, revise: Boolean })
const emit = defineEmits(['select'])
// Adjacent pieces rejoin at their original offsets
// so removing a passage cannot place a quote on the other side of a gap.
const pieces = computed(() =>
  props.base.sources.flatMap((source) => {
    const parts = []
    let { raw, from } = source
    const width = source.words ? 360 : 160
    while (raw.length > width) {
      let end = raw.lastIndexOf('\n', width - 1) + 1
      if (end < 48) end = raw.lastIndexOf('。', width - 1) + 1
      if (end < 48) end = /[\uD800-\uDBFF]/u.test(raw[width - 1]) ? width - 1 : width
      if (!raw.slice(end).trim()) break
      parts.push({ source, from, to: from + end, raw: raw.slice(0, end) })
      from += end
      raw = raw.slice(end)
    }
    parts.push({ source, from, to: source.to, raw })
    return parts
  }),
)
const rows = computed(() =>
  pieces.value.map((part) => ({
    ...part,
    index: props.selected.findIndex((s) => s.from <= part.from && s.to >= part.to),
  })),
)
function choose(part, only) {
  const selected = []
  for (const row of rows.value) {
    const selectedNow = row.index >= 0
    const include = only ? part === row : part === row ? !selectedNow : selectedNow
    if (!include) continue
    const previous = selected.at(-1)
    if (previous?.to === row.from && row.from > row.source.from) {
      previous.to = row.to
      previous.raw += row.raw
    } else selected.push({ ...row.source, from: row.from, to: row.to, raw: row.raw })
  }
  emit('select', selected)
}
</script>

<template>
  <details :open="base.delta || base.search || revise">
    <summary>
      {{ base.search ? '已读中找到的原文' : '查看将发送的原文' }}<InkIcon name="caret-down" />
    </summary>
    <div class="excerpt-row" v-for="(part, i) in rows" :key="part.from">
      <div class="labels">
        <button class="toggle" :aria-pressed="part.index >= 0" @click="choose(part, false)">
          <i><InkIcon v-if="part.index >= 0" name="check" /></i>
          <span>{{ part.index < 0 ? '不发' : base.search ? 'R' + (part.index + 1) : '选段 ' + (i+1) }} · {{ part.source.title }}</span>
        </button>
        <button v-if="rows.length > 1" @click="choose(part, true)">只选这段</button>
      </div>
      <small v-if="part.source.words">{{ part.source.words.join(' · ') }}</small>
      <p :class="{ skipped: part.index < 0 }">{{ part.raw }}</p>
    </div>
    <button
      v-if="base.length !== selected.reduce((sum, s) => sum + s.raw.length, 0)"
      @click="emit('select', base.sources)"
    >
      恢复全部原文
    </button>
  </details>
</template>

<style scoped>
summary,
.labels {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 46px;
}
summary {
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
details[open] summary svg {
  transform: rotate(180deg);
}
summary,
.labels button,
details > button {
  padding: 0;
  font-size: 14px;
  color: var(--text-secondary);
}
summary svg {
  width: 16px;
}
.excerpt-row {
  border-top: 1px solid var(--hairline-soft);
  padding-bottom: 14px;
  scroll-margin-bottom: 66px;
}
.toggle {
  min-width: 0;
  text-align: left;
}
.toggle span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.toggle i {
  flex: none;
  width: 18px;
  height: 18px;
  border: 1px solid;
  display: grid;
  place-content: center;
  border-radius: 50%;
}
.toggle i svg {
  width: 14px;
  height: 14px;
}
.toggle[aria-pressed='true'] i {
  color: var(--surface-workbench);
  background: var(--text-primary);
}
.labels button + button {
  flex: none;
  margin-left: 12px;
}
.excerpt-row p {
  white-space: pre-wrap;
  font: 16px/1.8 var(--prose);
}
.skipped {
  color: var(--text-secondary);
}
.excerpt-row small {
  margin: -2px 0 6px;
}
</style>
