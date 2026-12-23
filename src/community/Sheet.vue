<script setup>
import { provide, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import { Popup } from 'vant'
import { X } from 'lucide-vue-next'
import { ui } from './state'

const props = defineProps({
  show: Boolean,
  title: String,
  stretch: Boolean,
  returnFocus: Object,
  goBack: Function,
})
const emit = defineEmits(['close', 'closed'])
const previewOpen = ref(false)
provide('pinixSheetPreview', previewOpen)
const tall = ref(false),
  typing = ref(false),
  heading = ref(null)
// Keep the target under the finger when tapping Save blurs a text field.
// Collapsing on blur can move the button between pointerdown and pointerup.
function editing(event) {
  if (event.target.tagName === 'TEXTAREA') typing.value = true
}
watch(
  () => props.title,
  () => {
    typing.value = false
  },
)
function toggleSize() {
  tall.value = !(tall.value || typing.value)
  typing.value = false
}
let source,
  y = 0,
  x = 0
function start(e) {
  y = e.clientY
  x = e.clientX
  e.target.setPointerCapture(e.pointerId)
}
function end(e) {
  const dy = e.clientY - y
  if (Math.abs(dy) < 32 || Math.abs(dy) < Math.abs(e.clientX - x)) return
  if (dy > 0 && !tall.value && !typing.value) emit('close')
  else tall.value = dy < 0
  typing.value = false
}
function back(e) {
  if (!props.show || ui.panel) return
  if (e.type === 'keydown' && (e.key !== 'Escape' || e.target.closest?.('.van-dialog'))) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (previewOpen.value) previewOpen.value = false
  else if (props.goBack) props.goBack()
  else emit('close')
}
function detach() {
  window.removeEventListener('keydown', back, true)
  window.removeEventListener('pinax:mobile-back', back, true)
}
watch(
  () => props.show,
  (show) => {
    if (!show) {
      previewOpen.value = false
      detach()
      return
    }
    tall.value = false
    typing.value = false
    source = document.activeElement
    window.addEventListener('keydown', back, true)
    window.addEventListener('pinax:mobile-back', back, true)
  },
  { immediate: true },
)
onBeforeUnmount(detach)
function opened() {
  if (!ui.panel) heading.value?.focus({ preventScroll: true })
}
function closed() {
  emit('closed')
  nextTick(() => {
    if (!ui.panel && !props.show) (props.returnFocus || source)?.focus?.({ preventScroll: true })
  })
}
</script>
<template>
  <Popup
    :show="show"
    round
    position="bottom"
    :aria-label="title"
    :close-on-popstate="false"
    @click-overlay="emit('close')"
    @opened="opened"
    @closed="closed"
  >
    <section class="sheet movable" :class="{ stretch, tall: tall || typing, expanded: tall }" @focusin="editing">
      <div class="grip" @pointerdown="start" @pointerup="end" @dblclick="toggleSize"></div>
      <header>
        <slot name="leading" />
        <h2 tabindex="-1" ref="heading">{{ title }}</h2>
        <slot name="heading" /><button aria-label="关闭" @click="emit('close')"><X /></button>
      </header>
      <div class="scroll"><slot /></div>
      <slot name="footer" />
    </section>
  </Popup>
</template>
<style scoped>
.sheet.movable {
  max-height: 90dvh;
  display: flex;
  flex-direction: column;
  padding-top: 0;
  transition: height 0.18s ease;
}
.stretch {
  height: 62dvh;
}
.stretch:has(.sketch) {
  min-height: min(660px, 90dvh);
}
.tall {
  height: 90dvh;
}
.movable header {
  margin-bottom: 6px;
  flex: none;
}
.movable h2 {
  outline: 0;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.grip {
  touch-action: none;
  height: 22px;
  display: grid;
  place-items: center;
  flex: none;
  cursor: grab;
}
.grip::after {
  content: '';
  height: 4px;
  width: 34px;
  background: var(--border);
  border-radius: 4px;
}
.scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
}
.stretch .scroll {
  flex: 1;
}
@media (max-height: 480px) {
  .stretch {
    height: 90dvh;
  }
  .grip {
    height: 16px;
  }
}
</style>
