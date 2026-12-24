<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { ChevronDown, Maximize2, Minimize2, Moon, Sun, Wifi, Signal, BatteryFull } from 'lucide-vue-next'

const devices = [
  [320, 690],
  [390, 844],
  [430, 932],
]
const links = [
  ['/', '阅读'],
  ['/worlds', '世界'],
  ['/writing', '写作'],
  ['/shelf', '书架'],
]
const device = ref(1),
  actual = ref(false),
  frame = ref()
const [initial] = location.hash.slice(1).split('?')
const src = '/' + (initial.startsWith('/') ? location.hash : '#/')
const route = ref(initial || '/')
const dark = ref(false)
const size = ref([innerWidth, innerHeight])
function resize() {
  size.value = [innerWidth, innerHeight]
}
window.addEventListener('resize', resize)
const fit = computed(() => {
  const [width, height] = devices[device.value]
  const [w, h] = size.value
  const scale = actual.value
    ? 1
    : Math.min(1, (w - 30) / (width + 8), Math.max(0.45, (h - 113) / (height + 8)))
  return {
    width: (width + 8) * scale + 'px',
    height: (height + 8) * scale + 'px',
    '--width': width + 'px',
    '--height': height + 'px',
    '--scale': scale,
  }
})
const section = computed(() => {
  if (/^\/(writing|write)\b/.test(route.value)) return '/writing'
  if (/^\/worlds?\b/.test(route.value)) return '/worlds'
  if (/^\/(shelf|local-read)\b/.test(route.value)) return '/shelf'
  return '/'
})
const bright = ref(false)
const time = ref('')
function updateClock() {
  time.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}
updateClock()
const clock = setInterval(updateClock, 30000)
function visit(path) {
  const doc = frame.value.contentDocument
  const tab = doc.querySelector('.dock a[href^="#' + path + '"]')
  if (tab) tab.click()
  else frame.value.contentWindow.location.hash = path
}
function syncRoute() {
  const child = frame.value.contentWindow
  route.value = child.location.hash.slice(1).split('?')[0]
  if (location.hash !== child.location.hash)
    history.replaceState(null, '', location.pathname + child.location.hash)
  bar.disconnect()
  if (route.value === '/')
    bar.observe(child.document.getElementById('app'), { childList: true, subtree: true })
  readBar()
}
function toggleTheme() {
  const root = frame.value.contentDocument.documentElement
  root.classList.toggle('theme-light', dark.value)
  root.classList.toggle('theme-dark', !dark.value)
}
function readBar() {
  const child = frame.value.contentWindow
  bright.value =
    route.value === '/' && child.scrollY < 12 && !!child.document.querySelector('.front .lead img')
}
const bar = new MutationObserver(readBar)
const theme = new MutationObserver(() => {
  dark.value = frame.value.contentDocument.documentElement.classList.contains('theme-dark')
})
function connect() {
  const child = frame.value.contentWindow
  const doc = child.document
  const root = doc.documentElement
  root.classList.add('simulated')
  dark.value = root.classList.contains('theme-dark')
  theme.disconnect()
  theme.observe(root, { attributes: true, attributeFilter: ['class'] })
  syncRoute()
  child.addEventListener('popstate', syncRoute)
  child.navigation?.addEventListener('currententrychange', syncRoute)
  child.addEventListener('scroll', readBar, { passive: true })
}
onBeforeUnmount(() => {
  bar.disconnect()
  theme.disconnect()
  window.removeEventListener('resize', resize)
  clearInterval(clock)
})
</script>

<template>
  <main :class="{ night: dark }">
    <header>
      <span class="brand"
        ><img src="/pinax-icon-192.png" width="27" height="27" alt="" />Pinix<small>手机预览</small></span
      >
      <nav aria-label="页面">
        <button
          v-for="[path, label] in links"
          :key="path"
          :aria-pressed="section === path"
          @click="visit(path)"
        >
          {{ label }}
        </button>
      </nav>
      <div class="tools">
        <label>
          <select aria-label="手机尺寸" v-model="device">
            <option v-for="([w, h], i) in devices" :key="w" :value="i">{{ w }} × {{ h }}</option>
          </select>
          <ChevronDown />
        </label>
        <button :aria-pressed="dark" :title="dark ? '切换日间' : '切换夜间'" @click="toggleTheme">
          <Sun v-if="dark" /><Moon v-else />{{ dark ? '日间' : '夜间' }}
        </button>
        <button :aria-pressed="actual" :title="actual ? '适应窗口' : '实际大小'" @click="actual = !actual">
          <Minimize2 v-if="actual" /><Maximize2 v-else />
        </button>
      </div>
    </header>
    <section>
      <div :style="fit">
        <div class="phone">
          <iframe ref="frame" title="Pinix" :src="src" @load="connect" />
          <div aria-hidden="true" class="status" :class="{ bright }">
            <time>{{ time }}</time
            ><Signal /><Wifi /><BatteryFull />
          </div>
          <div class="home" aria-hidden="true"></div>
        </div>
      </div>
    </section>
  </main>
</template>

<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font:
    14px -apple-system,
    'Segoe UI',
    'Microsoft YaHei',
    sans-serif;
}
main {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  background: #edeff1;
  color: #23262c;
  --ink: #22242a;
  --head: #fcfcfd;
  --mute: #5c6068;
  --well: #eceef0;
  --active: #fff;
  --line: #d8dadd;
  --paper: #fff;
}
.night {
  background: #212326;
  color: #f3f4f6;
  --ink: #f3f4f6;
  --head: #191b1d;
  --mute: #bfc2c7;
  --well: #2a2d30;
  --active: #45474b;
  --line: #393b3f;
  --paper: #131314;
  color-scheme: dark;
}
header,
.tools,
.brand,
nav,
button,
label {
  display: flex;
  align-items: center;
}
header {
  height: 60px;
  position: relative;
  background: var(--head);
  border-bottom: 1px solid var(--line);
  padding-inline: clamp(14px, 3vw, 40px);
  justify-content: space-between;
}
button,
select {
  border: 0;
  font: inherit;
  background: none;
  cursor: pointer;
  color: inherit;
}
button {
  height: 34px;
  justify-content: center;
  gap: 7px;
  border-radius: 7px;
  min-width: 34px;
}
button:hover,
label:hover {
  background: var(--well);
}
button:active {
  opacity: 0.65;
}
.brand {
  font-size: 21px;
  font-weight: 650;
  gap: 10px;
  letter-spacing: -0.03em;
}
.brand img {
  border-radius: 7px;
}
small {
  font:
    500 13px/1.4 'Segoe UI',
    'Microsoft YaHei',
    sans-serif;
  color: var(--mute);
  letter-spacing: 0.035em;
}
nav {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  background: var(--well);
  border-radius: 11px;
  padding: 3px;
  color: var(--mute);
}
nav button {
  min-width: 62px;
  height: 31px;
  font-size: 13px;
}
nav [aria-pressed='true'] {
  background: var(--active);
  color: var(--ink);
  box-shadow: 0 1px 4px #0002;
  font-weight: 650;
}
.tools {
  gap: 9px;
  color: var(--mute);
  font-size: 13px;
}
svg {
  width: 18px;
  height: 18px;
  stroke-width: 1.8;
}
label {
  position: relative;
  border-radius: 7px;
}
label svg {
  width: 14px;
  pointer-events: none;
  position: absolute;
  right: 6px;
}
select {
  appearance: none;
  padding: 8px 26px 8px 10px;
  font-variant-numeric: tabular-nums;
}
option {
  background: var(--head);
}
section {
  display: flex;
  overflow: auto;
  padding: 21px 8px 29px;
}
section > div {
  margin: auto;
  flex: none;
}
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
@media (max-width: 820px) {
  .brand small {
    display: none;
  }
  .tools {
    gap: 3px;
  }
  nav button {
    min-width: 48px;
  }
  nav {
    position: static;
    transform: none;
  }
}
@media (max-width: 580px) {
  .brand,
  nav {
    display: none;
  }
  .tools {
    width: 100%;
    justify-content: center;
  }
  header {
    height: 46px;
  }
}
</style>
