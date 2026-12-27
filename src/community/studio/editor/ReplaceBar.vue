<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { scanLiteral } from '../../../services/authoring/authoringSearchText'
import { selectionBand } from './selectionBand'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ input: Object, text: String, blocked: Boolean, seed: String, note: Boolean })
const emit = defineEmits(['change', 'close'])
const search = ref()
const query = ref(props.seed)
const replacement = ref('')
const index = ref(0)
const pending = ref(false)
const composing = ref(false)
const initial = { top: props.input.scrollTop, start: props.input.selectionStart }
let edited = false
const hits = computed(() => Array.from(scanLiteral(props.text, query.value, { matchCase: true })))
const active = computed(() => hits.value[index.value])
const disabled = computed(
  () => !active.value || composing.value || props.blocked || query.value === replacement.value,
)
function focusNext(start) {
  index.value = Math.max(
    0,
    hits.value.findIndex((hit) => hit.start >= start),
  )
}
function move(step) {
  if (hits.value.length) index.value = (index.value + step + hits.value.length) % hits.value.length
}
function enter(event) {
  if (event.isComposing || composing.value) return
  event.preventDefault()
  if (event.target === search.value) move(event.shiftKey ? -1 : 1)
  else change(false)
}
watch(query, () => focusNext(initial.start), { immediate: true })
watch(() => props.text, () => {
  edited = true
  if (!active.value) focusNext(props.input.selectionStart)
})
watch([query, replacement, () => props.text], () => {
  pending.value = false
})
watch(
  [active, () => props.text],
  ([hit], _, cleanup) => {
    if (!hit || props.input.value !== props.text) return
    const band = selectionBand(props.input, hit)
    if (document.activeElement !== props.input) band.reveal()
    cleanup(band.remove)
  },
  { immediate: true, flush: 'post' },
)
async function change(all) {
  if (disabled.value || props.input.value !== props.text) return
  if (all && !pending.value) {
    pending.value = true
    return
  }
  const { start } = all ? hits.value[0] : active.value
  const { end } = all ? hits.value.at(-1) : active.value
  // Preserve all literal characters (including $ and backslashes) and submit
  // the affected span as a single undoable edit through the normal input path.
  const value = all
    ? props.text.slice(start, end).replaceAll(query.value, () => replacement.value)
    : replacement.value
  emit('change', start, end, value)
  await nextTick()
  focusNext(start + value.length)
}
function close() {
  if (!edited) props.input.scrollTo({ top: initial.top })
  emit('close')
}
onMounted(() => {
  search.value.focus({ preventScroll: true })
  search.value.select()
})
defineExpose({ close })
</script>

<template>
  <section
    class="replace"
    :aria-label="note ? '速记替换' : '本章替换'"
    @compositionstart="composing = true"
    @compositionend="composing = false"
  >
    <div class="strip">
      <div class="box">
        <input
          ref="search"
          v-model="query"
          :placeholder="note ? '在速记中查找' : '在本章中查找'"
          aria-label="要查找的文字"
          maxlength="240"
          spellcheck="false"
          enterkeyhint="next"
          @keydown.enter="enter"
        />
        <small v-if="query" role="status">{{ hits.length ? index + 1 + '/' + hits.length : '无匹配' }}</small>
      </div>
      <button aria-label="上一处" :disabled="hits.length < 2" @click="move(-1)">
        <InkIcon name="caret-up" />
      </button>
      <button aria-label="下一处" :disabled="hits.length < 2" @click="move(1)">
        <InkIcon name="caret-down" />
      </button>
      <button aria-label="关闭替换" @click="close"><InkIcon name="x" /></button>
    </div>
    <div v-if="!pending" class="strip">
      <div class="box">
        <input
          v-model="replacement"
          placeholder="替换为"
          aria-label="替换为"
          spellcheck="false"
          maxlength="500"
          @keydown.enter="enter"
        />
      </div>
      <button class="one" :disabled="disabled" @click="change(false)">替换</button>
      <button class="all" :disabled="disabled" @click="change(true)">全部替换</button>
    </div>
    <div v-else class="strip confirm">
      <span role="status">
        {{ note ? '速记' : '本章' }}{{ replacement ? '' : '删除' }} {{ hits.length }} 处<template v-if="replacement">改为「<bdi>{{ replacement }}</bdi>」</template>
      </span>
      <button @click="pending = false">取消</button>
      <button class="all" :disabled="disabled" @click="change(true)">
        确认{{ replacement ? '替换' : '删除' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.replace {
  flex: none;
  padding: 6px 6px 8px var(--gutter);
  box-shadow: 0 -1px var(--hairline-soft);
  color: var(--text-primary);
  font: 14px/1.5 var(--font-interface);
}
.strip,
.box {
  display: flex;
  align-items: center;
}
.box {
  min-width: 0;
  flex: 1;
  padding: 0 10px;
  background: var(--paper-fold);
  border-radius: var(--control-radius);
}
.box:focus-within {
  box-shadow: inset 0 0 0 1px var(--hairline-soft);
}
.box input {
  min-width: 0;
  height: 40px;
  padding: 0;
  font-size: 16px;
  border: 0;
  background: transparent;
  outline: none;
}
.box small {
  white-space: nowrap;
  padding-left: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.strip button {
  padding: 0;
}
.one {
  width: 52px;
}
.all {
  width: 80px;
  font-weight: 650;
}
.confirm span {
  display: flex;
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.confirm bdi {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: pre;
  font-weight: 600;
}
</style>
