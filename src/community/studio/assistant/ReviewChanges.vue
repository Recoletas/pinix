<script setup>
import { computed, ref } from 'vue'
import { reviewEdits, selectedText } from '../../../services/writing/textRevisions'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({
  original: String,
  proposal: String,
  parts: Array,
  disabled: Boolean,
  pending: Boolean,
})
defineEmits(['adopt'])
const review = computed(() => props.parts && reviewEdits(props.parts))
const kept = ref(new Set())
const custom = ref(null)
const typing = ref(false)
const result = computed(
  () => custom.value ?? (review.value ? selectedText(review.value, kept.value) : props.proposal),
)
const total = computed(() => review.value?.edits.length || 0)
function toggle(i) {
  if (kept.value.has(i)) kept.value.delete(i)
  else kept.value.add(i)
}
function context(text, before) {
  text = before ? text.slice(text.lastIndexOf('\n') + 1) : text.split('\n', 1)[0]
  const chars = Array.from(text)
  if (chars.length <= 18) return text
  return before ? '…' + chars.slice(-18).join('') : chars.slice(0, 18).join('') + '…'
}
function visible(value) {
  return value.trim() ? value : value.replaceAll('\n', '↵').replaceAll(' ', '␣').replaceAll('　', '□')
}
</script>
<template>
  <section class="review">
    <template v-if="review && custom === null">
      <div v-if="total" class="review-tools">
        <small aria-live="polite">已选 {{ total - kept.size }} / {{ total }} 处</small>
        <button
          v-if="total > 1"
          :disabled="pending"
          @click="kept.size ? kept.clear() : (kept = new Set(review.edits.keys()))"
        >
          {{ kept.size ? '全选' : '全部保留原文' }}
        </button>
      </div>
      <p v-else class="muted">建议和选段相同。</p>
      <button
        v-for="(edit, i) in review.edits"
        :key="i"
        class="passage"
        :aria-pressed="!kept.has(i)"
        :disabled="pending"
        @click="toggle(i)"
      >
        <i><InkIcon v-if="!kept.has(i)" name="check" /></i>
        <span
          >{{ context(edit.prefix, true) }}<del v-if="edit.before">{{ visible(edit.before) }}</del
          ><ins v-if="edit.after">{{ visible(edit.after) }}</ins
          >{{ context(review.edits[i + 1]?.prefix ?? review.suffix, false) }}</span
        >
      </button>
    </template>
    <template v-else>
      <details>
        <summary>原文</summary>
        <p>{{ original }}</p>
      </details>
      <label
        >建议文字<textarea
          :value="result"
          rows="7"
          spellcheck="false"
          :readonly="pending"
          @compositionstart="typing = true"
          @compositionend="typing = false"
          @input="custom = $event.target.value"
        />
      </label>
    </template>
    <footer class="review-tools">
      <button v-if="review" :disabled="typing || pending" @click="custom = custom === null ? result : null">
        {{ custom === null ? '编辑已选文字' : '放弃手改' }}
      </button>
      <button
        class="action"
        :disabled="disabled || typing || !result.trim() || original === result"
        @click="$emit('adopt', result)"
      >
        {{ custom === null && total > 1 ? '采用 ' + (total - kept.size) + ' 处' : '替换选段' }}
      </button>
    </footer>
  </section>
</template>
<style scoped>
.review-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.review-tools small,
.review-tools button:not(.action),
summary {
  color: var(--text-secondary);
  padding: 0;
  font-size: 14px;
}
.passage {
  gap: 14px;
  width: 100%;
  text-align: left;
  align-items: flex-start;
  padding: 16px 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 17px/1.9 var(--prose);
  border-top: 1px solid var(--hairline-soft);
}
.passage span {
  flex: 1;
  min-width: 0;
}
.passage i {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 6px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px var(--text-muted);
  display: grid;
  place-items: center;
}
.passage[aria-pressed='true'] i {
  color: var(--surface-workbench);
  background: var(--text-primary);
  box-shadow: none;
}
.passage svg {
  width: 14px;
  height: 14px;
}
ins,
del {
  white-space: pre-wrap;
  text-underline-offset: 4px;
}
ins {
  background: var(--accent-light);
}
del + ins {
  margin-inline-start: 0.26em;
}
del {
  color: var(--text-secondary);
}
.passage[aria-pressed='false'] del {
  text-decoration: none;
}
.passage[aria-pressed='false'] ins {
  text-decoration: line-through;
  color: var(--text-muted);
  background: none;
}
details {
  margin-bottom: 14px;
}
p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: 16px/1.8 var(--prose);
}
footer {
  position: sticky;
  bottom: 0;
  border-top: 1px solid var(--hairline-soft);
  background: var(--surface-workbench);
  padding: 10px 0;
}
footer .action {
  margin-left: auto;
}
</style>
