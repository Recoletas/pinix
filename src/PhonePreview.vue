<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { ChevronDown, Maximize2, Minimize2, Moon, Sun } from 'lucide-vue-next'
import PhoneScreen from './PhoneScreen.vue'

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
  phone = ref()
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
  const scale = actual.value ? 1 : Math.min(1, (w - 30) / (width + 8), Math.max(0.45, (h - 113) / (height + 8)))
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
function visit(path) {
  const doc = phone.value.frame.contentDocument
  const tab = doc.querySelector('.dock a[href^="#' + path + '"]')
  if (tab) tab.click()
  else phone.value.frame.contentWindow.location.hash = path
}
function syncRoute(hash) {
  route.value = hash.slice(1).split('?')[0]
  if (location.hash !== hash) history.replaceState(null, '', location.pathname + hash)
}
function toggleTheme() {
  const root = phone.value.frame.contentDocument.documentElement
  root.classList.toggle('theme-light', dark.value)
  root.classList.toggle('theme-dark', !dark.value)
}
onBeforeUnmount(() => window.removeEventListener('resize', resize))
</script>

<template>
  <main :class="{ night: dark }">
    <header>
      <span class="brand"
        ><img src="/pinax-icon-192.png" width="27" height="27" alt="" />Pinix<small>手机预览</small></span
      >
      <nav aria-label="页面">
        <button v-for="[path, label] in links" :key="path" :aria-pressed="section === path" @click="visit(path)">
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
        <PhoneScreen ref="phone" :src="src" @route="syncRoute" @theme="dark = $event" />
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
