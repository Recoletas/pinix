<script setup>
import InkIcon from './InkIcon.vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import { Popup } from 'vant'
import { trapFocusWithin } from '../../../composables/useTransientLayer'

defineProps({ label: { type: String, required: true } })
const open = ref(false)
const trigger = ref(),
  list = ref()
function back(e) {
  if (e.type === 'keydown' && e.key !== 'Escape') return
  e.preventDefault()
  e.stopImmediatePropagation()
  open.value = false
}
function detach() {
  window.removeEventListener('pinax:mobile-back', back, true)
  window.removeEventListener('keydown', back, true)
}
watch(open, (visible) => {
  if (!visible) return detach()
  window.addEventListener('pinax:mobile-back', back, true)
  window.addEventListener('keydown', back, true)
})
function restore() {
  if (
    !open.value &&
    (document.activeElement === document.body || list.value?.contains(document.activeElement))
  )
    trigger.value?.focus({ preventScroll: true })
}
onBeforeUnmount(detach)
</script>

<template>
  <button ref="trigger" :aria-label="label" :aria-expanded="open" aria-haspopup="dialog" @click="open = true">
    <slot name="icon"><InkIcon name="dots-three" /></slot>
  </button>
  <Popup
    v-model:show="open"
    teleport="body"
    position="right"
    transition="ink-options"
    :aria-label="label"
    :overlay-style="{ background: 'transparent' }"
    :duration="open ? 0.16 : 0.12"
    class="ink-pop"
    @opened="list?.querySelector('button:not([disabled]), a')?.focus({ preventScroll: true })"
    @closed="restore"
  >
    <div class="options" ref="list" @click="open = false" @keydown="trapFocusWithin($event, list)">
      <slot />
    </div>
  </Popup>
</template>
<style>
.ink-pop.van-popup {
  top: var(--bar-height);
  right: calc(max(0px, (100vw - var(--page)) / 2) + max(12px, env(safe-area-inset-right)));
  transform: none;
  background: var(--surface-workbench);
  color: var(--text-primary);
  box-shadow:
    0 6px 34px #0002,
    0 1px 4px #0001;
  border-radius: 14px;
  transform-origin: right top;
  transition:
    opacity 0.16s ease,
    transform 0.16s var(--ease-paper);
}
.ink-pop.ink-options-enter-from,
.ink-pop.ink-options-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}
.ink-pop .options {
  display: grid;
  padding: 5px;
  width: 198px;
  max-height: calc(100dvh - var(--bar-height) - var(--dock-height));
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--hairline-soft);
  border-radius: inherit;
  font: 14px/1.4 var(--font-interface);
}
.ink-pop .options :is(a, button) {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  text-decoration: none;
  background: none;
  border: 0;
  border-radius: 9px;
  padding: 6px 12px;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.ink-pop .options hr {
  margin: 4px 10px;
  border: none;
  border-top: 1px solid var(--hairline-soft);
}
.ink-pop .options :is(a, button):active {
  background: var(--accent-light);
}
.ink-pop .options svg {
  width: 18px;
  height: 18px;
  stroke-width: 1.6;
}
.ink-pop .options .checked {
  margin-left: auto;
}
</style>
