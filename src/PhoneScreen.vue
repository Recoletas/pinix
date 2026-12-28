<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { BatteryFull, Signal, Wifi } from 'lucide-vue-next'

defineProps({ src: { type: String, required: true } })
const emit = defineEmits(['theme', 'route', 'ready'])
const frame = ref()
defineExpose({ frame })
let listeners
const bright = ref(false)
const time = ref('')
function updateClock() {
  time.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}
updateClock()
const clock = setInterval(updateClock, 30000)

function syncRoute() {
  const child = frame.value?.contentDocument?.defaultView
  if (!child) return
  emit('route', child.location.hash)
  bar.disconnect()
  if (child.location.hash === '#/' && child.document.getElementById('app')) {
    bar.observe(child.document.getElementById('app'), { childList: true, subtree: true })
  }
  readBar()
}
function readBar() {
  const child = frame.value?.contentDocument?.defaultView
  if (!child) return
  bright.value =
    child.location.hash === '#/' && child.scrollY < 12 && !!child.document.querySelector('.front .lead img')
}
function syncTheme() {
  const root = frame.value?.contentDocument?.documentElement
  if (root) emit('theme', root.classList.contains('theme-dark'))
}
const bar = new MutationObserver(readBar)
const theme = new MutationObserver(syncTheme)
function connect() {
  listeners?.abort()
  bar.disconnect()
  theme.disconnect()
  const child = frame.value?.contentDocument?.defaultView
  if (!child) return
  const root = child.document.documentElement
  root.classList.add('simulated')
  syncTheme()
  theme.observe(root, { attributes: true, attributeFilter: ['class'] })
  syncRoute()
  listeners = new AbortController()
  const { signal } = listeners
  child.addEventListener('popstate', syncRoute, { signal })
  child.addEventListener('hashchange', syncRoute, { signal })
  child.navigation?.addEventListener('currententrychange', syncRoute, { signal })
  child.addEventListener('scroll', readBar, { passive: true, signal })
  emit('ready', child)
}
onBeforeUnmount(() => {
  listeners?.abort()
  bar.disconnect()
  theme.disconnect()
  clearInterval(clock)
})
</script>

<template>
  <div class="phone">
    <iframe ref="frame" title="Pinix" :src="src" @load="connect" />
    <div aria-hidden="true" class="status" :class="{ bright }">
      <time>{{ time }}</time
      ><Signal /><Wifi /><BatteryFull />
    </div>
    <div class="home" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.phone {
  width: calc(var(--width) + 8px);
  height: calc(var(--height) + 8px);
  box-sizing: border-box;
  transform: scale(var(--scale));
  transform-origin: top left;
  position: relative;
  background: var(--paper);
  border: 4px solid #202125;
  border-radius: 45px;
  overflow: hidden;
  box-shadow:
    0 0 0 1px #76797e40,
    0 2px 5px #1516191f,
    0 12px 36px -9px #17191c32;
}
iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
.status,
.home {
  position: absolute;
  pointer-events: none;
}
.status {
  top: 0;
  inset-inline: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 40px;
  padding: 3px 8.5% 0 9%;
  background: var(--paper);
}
.status.bright {
  color: white;
  background: none;
  text-shadow: 0 1px 4px #0004;
}
.status svg {
  width: 17px;
  stroke-width: 2.8;
}
.status svg:last-child {
  width: 24px;
  height: 24px;
  stroke-width: 1.9;
}
time {
  font:
    650 15px/1.2 'Segoe UI',
    sans-serif;
  margin-right: auto;
}
.home {
  bottom: 6px;
  height: 4px;
  width: 31%;
  background: currentColor;
  opacity: 0.83;
  left: 34.5%;
  border-radius: 6px;
}
</style>
