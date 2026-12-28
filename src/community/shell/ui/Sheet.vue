<script setup>
import InkIcon from './InkIcon.vue'
import { provide, ref, watch, watchEffect, onBeforeUnmount, nextTick } from 'vue'
import { Popup } from 'vant'
import { ui } from '../runtime/navigation'
import { trapFocusWithin } from '../../../composables/useTransientLayer'
import { usePageViewport } from '../runtime/usePageViewport'

const props = defineProps({
  show: Boolean,
  title: String,
  stretch: Boolean,
  expanded: Boolean,
  full: Boolean,
  context: String,
  returnFocus: Object,
  goBack: Function,
})
const emit = defineEmits(['close', 'closed', 'opened'])
// The owner clears its tool name before Vant finishes closing. Keep the same
// geometry until hidden so a full page never shrinks into a sheet on exit.
const page = ref(false)
watchEffect(() => {
  if (props.show) page.value = props.full
})
const viewport = usePageViewport(() => page.value && props.show)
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
const sheet = ref()
const dragging = ref(false)
const height = ref(0)
let source,
  drag,
  moved = false
function start(e) {
  if (!e.isPrimary || e.button !== 0) return
  moved = false
  const current = sheet.value.getBoundingClientRect().height
  drag = { y: e.clientY, height: current, tall: tall.value || typing.value }
  e.currentTarget.setPointerCapture(e.pointerId)
}
function move(e) {
  if (!drag || !e.isPrimary) return
  const dy = e.clientY - drag.y
  if (!moved && Math.abs(dy) < 4) return
  moved = true
  dragging.value = true
  height.value = Math.max(64, drag.height - dy)
}
function end(e) {
  if (!drag || !e.isPrimary) return
  const dy = e.clientY - drag.y
  const wasTall = drag.tall
  drag = null
  dragging.value = false
  height.value = 0
  if (e.type === 'pointercancel' || !moved || Math.abs(dy) < 32) return
  if (dy > 0 && !wasTall) emit('close')
  else {
    tall.value = dy < 0
    typing.value = false
  }
}
function tap(e) {
  if (!moved || e.detail === 0) toggleSize()
  moved = false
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
      drag = null
      dragging.value = false
      height.value = sheet.value?.getBoundingClientRect().height || 0
      previewOpen.value = false
      detach()
      return
    }
    tall.value = props.expanded
    height.value = 0
    typing.value = false
    source = document.activeElement
    window.addEventListener('keydown', back, true)
    window.addEventListener('pinax:mobile-back', back, true)
  },
  { immediate: true },
)
onBeforeUnmount(detach)
function opened() {
  emit('opened')
  if (!ui.panel && !sheet.value?.contains(document.activeElement)) heading.value?.focus({ preventScroll: true })
}
function closed() {
  if (props.show) return
  height.value = 0
  nextTick(() => {
    if (props.show) return
    if (!ui.panel) (props.returnFocus || source)?.focus?.({ preventScroll: true })
    emit('closed')
  })
}
</script>
<template>
  <Popup
    :show="show"
    :round="!page"
    :class="{ 'tool-page': page }"
    :style="viewport"
    :overlay="!page"
    :duration="page ? 0 : show ? 0.23 : 0.18"
    position="bottom"
    :aria-label="title"
    :aria-modal="page || undefined"
    :close-on-popstate="false"
    @click-overlay="emit('close')"
    @opened="opened"
    @closed="closed"
  >
    <section
      ref="sheet"
      class="sheet movable"
      :style="height ? { height: height + 'px' } : undefined"
      :class="{ stretch, tall: tall || typing, expanded: tall, dragging }"
      @keydown="page && trapFocusWithin($event, $event.currentTarget)"
      @focusin="editing"
    >
      <button
        v-if="!page"
        type="button"
        class="grip"
        :aria-label="tall || typing ? '缩小面板' : '展开面板'"
        :aria-expanded="tall || typing"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @click="tap"
      ></button>
      <header>
        <button v-if="page && !goBack" aria-label="关闭" @click="emit('close')"><InkIcon name="caret-left" /></button>
        <slot v-else name="leading" />
        <h2 tabindex="-1" ref="heading">{{ title }}</h2>
        <slot name="heading" />
        <small v-if="page && context" class="context">{{ context }}</small>
        <button v-if="!page" aria-label="关闭" @click="emit('close')"><InkIcon name="x" /></button>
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
  transition: height var(--ink-reveal);
  overflow: hidden;
}
.movable.dragging {
  transition: none;
  user-select: none;
}
.stretch {
  height: 62dvh;
}
.stretch:has(.sketch) {
  min-height: min(660px, 90dvh);
}
.stretch:has(.comic-desk.in-page) {
  min-height: min(720px, 90dvh);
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
.movable .grip {
  touch-action: none;
  width: 100%;
  min-height: 36px;
  padding: 0;
  height: 36px;
  margin-bottom: -6px;
  display: grid;
  place-items: center;
  flex: none;
  cursor: grab;
}
.grip::after {
  content: '';
  height: 4px;
  width: 36px;
  background: color-mix(in srgb, var(--text-secondary) 38%, transparent);
  border-radius: 4px;
  transition: background var(--ink-press), width var(--ink-press);
}
.movable .grip:active::after {
  width: 42px;
  background: var(--text-secondary);
}
.scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
}
.scroll:has(> .assistant-models.editing) {
  display: flex;
  flex-direction: column;
}
.stretch .scroll {
  flex: 1;
}
.van-popup.tool-page {
  top: 0;
  bottom: auto;
  height: 100dvh;
  width: 100%;
  max-width: none;
  max-height: none;
  overflow: hidden;
}
.tool-page .sheet.movable {
  height: 100%;
  max-height: none;
  width: min(100%, var(--page));
  margin: auto;
  padding: var(--safe-top) max(var(--gutter), env(safe-area-inset-right))
    max(12px, var(--safe-bottom)) max(var(--gutter), env(safe-area-inset-left));
  transition: none;
}
.tool-page .movable header {
  height: 50px;
  margin: 0 0 4px;
}
.tool-page .movable header button {
  margin: 0 -6px 0 -12px;
}
.tool-page .movable header .context {
  max-width: 52%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tool-page .scroll {
  flex: 1;
}
@media (max-height: 480px) {
  .stretch {
    height: 90dvh;
  }
  .movable .grip {
    height: 22px;
    min-height: 22px;
  }
}
</style>
