<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'

defineProps({ lines: Array, active: String, compact: Boolean, plain: Boolean, sequence: Boolean })
defineEmits(['read', 'next'])
const trim = (s, n, tail) => {
  const glyphs = Array.from(s)
  if (glyphs.length <= n) return s
  return tail ? '…' + glyphs.slice(-n).join('') : glyphs.slice(0, n).join('') + '…'
}
</script>
<template>
  <div
    class="lines"
    :class="{ compact, plain, sequence }"
    :aria-label="sequence ? '按原文顺序' : lines.length > 1 ? '对照原句' : '查到的原句'"
    role="group"
  >
    <div v-for="(row, i) in lines" :key="row.id" class="proof">
      <span v-if="sequence" class="index" aria-hidden="true">{{ i + 1 }}</span>
      <button
        type="button"
        :aria-current="active === row.id ? 'true' : undefined"
        :aria-label="'读原句「' + (row.word || trim(row.after, 10)) + '」' + row.title"
        @click="$emit('read', row)"
      >
        <span class="heading">{{ row.title }}</span>
        <b v-if="sequence && row.note">{{ row.note }}</b>
        <span v-if="plain || !row.word" class="quote">{{ row.before }}{{ row.word }}{{ row.after }}</span>
        <span v-else class="quote"
          >{{ trim(row.before, compact ? 4 : 24, true) }}<mark>{{ row.word }}</mark
          >{{ trim(row.after, compact ? 10 : 40) }}</span
        >
        <InkIcon name="arrow-up-right" />
      </button>
      <button
        v-if="!compact && row.size > 1"
        type="button"
        class="next"
        :aria-label="'下一处「' + row.word + '」'"
        @click="$emit('next', i)"
      >
        {{ row.index + 1 }} / {{ row.size }}<InkIcon name="caret-right" />
      </button>
    </div>
  </div>
</template>
<style scoped>
.proof {
  display: flex;
  align-items: flex-start;
  border-top: 1px solid var(--hairline-soft);
}
.proof button {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20px;
  text-align: left;
  padding: 12px 0;
  min-width: 0;
  gap: 4px;
  min-height: 44px;
  color: var(--text-primary);
}
.sequence .proof {
  border: 0;
  position: relative;
  gap: 12px;
}
.index {
  margin-top: 12px;
  width: 20px;
  border: 1px solid color-mix(in srgb, var(--text-primary) 25%, transparent);
  border-radius: 50%;
  text-align: center;
  font: 550 12px/18px var(--font-interface);
}
.sequence .proof:not(:last-child)::before {
  content: '';
  position: absolute;
  inset: 35px auto -9px 10px;
  border-left: 1px solid color-mix(in srgb, var(--text-primary) 25%, transparent);
}
.sequence .quote,
.sequence b {
  grid-column: 1 / -1;
  grid-row: auto;
}
.sequence b {
  font: 600 15px/1.6 var(--font-interface);
}
.sequence .quote {
  font-size: 15px;
}
.sequence svg {
  grid-area: 1 / 2;
}
.heading,
.next {
  font: 12px/1.6 var(--font-interface);
  color: var(--text-secondary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.quote {
  grid-row: 2;
  grid-column: 1 / -1;
  overflow-wrap: anywhere;
  font: 460 16px/1.8 var(--prose);
}
mark {
  background: none;
  color: inherit;
  border-bottom: 1px solid;
  font-weight: 680;
}
.proof button[aria-current] .heading {
  color: var(--text-primary);
  font-weight: 650;
}
.proof svg {
  width: 15px;
  height: 15px;
  color: var(--text-secondary);
}
.proof button.next {
  display: flex;
  flex: none;
  padding: 12px 0 12px 6px;
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
  min-width: 52px;
}
.compact .proof button {
  grid-template-columns: minmax(0, 24%) minmax(0, 1fr) 16px;
  padding: 2px 0;
  gap: 8px;
  align-items: center;
}
.compact .quote {
  grid-row: auto;
  grid-column: auto;
  font-size: 14px;
  line-height: 1.8;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.plain .quote {
  font-family: var(--font-interface);
  font-size: 14px;
}
</style>
