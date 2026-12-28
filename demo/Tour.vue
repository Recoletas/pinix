<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CornerDownRight,
  List,
  Maximize,
  Minimize,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  X,
} from 'lucide-vue-next'
import PhoneScreen from '../src/PhoneScreen.vue'
import { exerciseLine } from './recording'
import { useTour } from './useTour'

const canFill = document.fullscreenEnabled
const menu = ref()
const stage = ref()
const dark = ref(false)
const scale = ref(1)
const {
  groups,
  step,
  group,
  position,
  connected,
  session,
  showText,
  fullscreen,
  busy,
  message,
  move,
  jump,
  ready,
  toggleText,
  openMenu,
  toggleFull,
  offline,
  serial,
  evidence,
  locate,
} = useTour(menu)
const number = (n) => String(n + 1).padStart(2, '0')
const note = computed(() => {
  const { id, feature } = step.value
  if (id === 'join' && !connected.value) return feature + ' · 离线'
  if (['archive', 'graph', 'range', 'map'].includes(id)) {
    const range = id !== 'map' && import.meta.env.DEMO_NOVEL ? '第 5 章' : '第 3 节'
    return feature + ' · 演示至' + range
  }
  if (id === 'clues' || id === 'study') return feature + ' · TXT 副本'
  if (id === 'desk') return '练习稿 · 取自《铅青时分》样章'
  if (id === 'trace') return feature + ' · Qwen2.5 1.5B'
  if (id === 'end') return '《查无此人》· 试写结尾'
  return feature
})
const fit = computed(() => ({
  width: 398 * scale.value + 'px',
  height: 852 * scale.value + 'px',
  '--scale': scale.value,
}))
const observer = new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect
  scale.value = Math.min(width / 398, height / 852, 1.48)
})
onMounted(() => observer.observe(stage.value))
onBeforeUnmount(() => observer.disconnect())
</script>

<template>
  <main class="presentation" :class="{ free: !showText }">
    <header class="mast">
      <div class="mark"><em>Pinix</em><span>交互演示</span></div>
      <div class="commands">
        <button :aria-label="showText ? '隐藏讲解' : '显示讲解'" @click="toggleText">
          <PanelLeftClose v-if="showText" /><PanelLeftOpen v-else />
          <span>{{ showText ? '隐藏讲解' : '显示讲解' }}</span>
        </button>
        <button aria-label="目录" title="目录 (M)" @click="openMenu"><List /> <span>目录</span></button>
        <button
          v-if="canFill"
          class="fullscreen"
          :aria-label="fullscreen ? '退出全屏' : '全屏'"
          @click="toggleFull"
        >
          <Minimize v-if="fullscreen" /><Maximize v-else />
        </button>
      </div>
    </header>

    <section v-if="showText" class="copy">
      <div class="eyebrow">
        <span>{{ number(step.chapter) }}</span
        ><i></i><b>{{ group.name }}</b>
        <span class="context">{{ note }}</span>
      </div>
      <div :key="step.id" class="story" aria-live="polite">
        <h1>{{ step.title }}</h1>
        <template v-if="step.id === 'trace'">
          <p>{{ step.text }}</p>
          <div class="replay">
            <button :disabled="busy || evidence === 'checking'" @click="locate">
              {{ evidence === 'checking' ? '正在查前文' : '对照原文' }} <ArrowUpRight />
            </button>
            <div aria-live="polite">
              <p v-if="evidence === 'changed'">这段对话已变，旧回答不再适用。请按现在的稿子重新核对。</p>
              <p v-else-if="evidence === 'matched'"><span>助手当时的回答</span>{{ exerciseLine.answer }}</p>
              <p v-else><span>问助手</span>{{ exerciseLine.question }}</p>
            </div>
          </div>
        </template>
        <p v-else>{{ step.text }}</p>
        <div class="instruction">
          <CornerDownRight /><span>{{ step.tip }}</span>
        </div>
      </div>
      <div class="turns">
        <button
          class="back"
          aria-label="上一步"
          title="上一步 (←)"
          :disabled="busy || !position"
          @click="move(-1)"
        >
          <ArrowLeft />
        </button>
        <button class="next" :disabled="busy" @click="move(1)">
          {{ step.id === 'end' ? '回到开头' : '下一步' }} <ArrowRight />
        </button>
        <button
          class="reset"
          title="回到本步入口，保留已存稿件"
          aria-label="复位"
          :disabled="busy"
          @click="jump(step.id)"
        >
          <RotateCcw /><span>复位</span>
        </button>
      </div>
    </section>

    <div ref="stage" class="stage" :class="{ 'dark-phone': dark }">
      <div :style="fit" class="device">
        <PhoneScreen
          v-if="session"
          :key="serial"
          :src="'./index.html?tour&session=' + session + '#/'"
          @ready="ready"
          @theme="dark = $event"
        />
        <div v-if="busy" class="loading" role="status" aria-label="正在打开手机页面"></div>
      </div>
      <div v-if="message" class="error" role="alert">
        {{ message }}
        <div>
          <button v-if="connected" @click="offline">切到离线演示</button>
          <button @click="jump(step.id)">重试</button><button @click="message = ''">关闭</button>
        </div>
      </div>
    </div>

    <nav v-if="showText" class="chapters" aria-label="演示章节">
      <button
        v-for="(part, i) in groups"
        :key="part.name"
        :aria-current="i === step.chapter ? 'step' : null"
        :class="{ past: i < step.chapter }"
        :disabled="busy"
        @click="jump(part.steps[0].id)"
      >
        <i></i><span>{{ part.name }}</span>
      </button>
      <button class="pages" title="本节目录" @click="openMenu">
        {{ number(step.index) }}<small>/</small>{{ number(group.steps.length - 1) }}
      </button>
    </nav>

    <dialog ref="menu" aria-label="演示目录" @click.self="menu.close()">
      <div class="contents">
        <header>
          <h2>目录</h2>
          <button aria-label="关闭目录" @click="menu.close()"><X /></button>
        </header>
        <div class="parts">
          <section v-for="(part, i) in groups" :key="part.name">
            <h3>
              <i>{{ number(i) }}</i
              >{{ part.name }}
            </h3>
            <button
              v-for="item in part.steps"
              :key="item.id"
              :aria-current="step === item ? 'step' : null"
              :disabled="busy"
              @click="jump(item.id)"
            >
              {{ item.feature }} <ArrowRight v-if="step === item" />
            </button>
          </section>
        </div>
        <footer>方向键切换步骤 · M 打开目录 · Esc 关闭</footer>
      </div>
    </dialog>
  </main>
</template>
