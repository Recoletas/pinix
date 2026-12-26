<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { ArrowRight, Bookmark, ChevronLeft, Expand, List, Type, X } from 'lucide-vue-next'
import ReaderGallery from '../../src/community/reading/public/ReaderGallery.vue'
import { read, series, stories } from './issue'
import { resume, save, shelf } from './shelf'
import Preferences from './Preferences.vue'

const { id } = defineProps({ id: { type: String, required: true } })
const story = stories[id]
const art = story.art
const pictures = art ? [{ src: art.src, caption: art.title }] : []
const followups = (story.links || []).map(([key, label]) => ({ item: stories[key], label }))
const router = useRouter()
const settings = ref(null)
const gallery = ref(null)
const panel = ref('')
const page = ref(null)
const ratio = ref(0)
const saved = computed(() => shelf.saved.includes(id))
let delay
function back() {
  if (router.options.history.state.back) router.back()
  else router.replace('/')
}
async function show(kind) {
  panel.value = kind
  await nextTick()
  settings.value.showModal()
}

function remember() {
  if (!page.value) return
  const paragraphs = page.value.querySelectorAll('p.prose')
  const top = parseFloat(getComputedStyle(paragraphs[0]).scrollMarginTop)
  const line = Array.from(paragraphs).findIndex((el) => el.getBoundingClientRect().bottom > top)
  shelf.recent[id] = {
    line: line < 0 ? paragraphs.length - 1 : line,
    time: Date.now(),
    done: page.value.getBoundingClientRect().bottom <= innerHeight + 4,
  }
}
function progress() {
  const rect = page.value.getBoundingClientRect()
  ratio.value = Math.min(1, Math.max(0, (innerHeight - rect.top) / rect.height))
  clearTimeout(delay)
  delay = setTimeout(remember, 300)
}
const layout = new ResizeObserver(progress)
onMounted(() => {
  layout.observe(page.value)
  window.addEventListener('resize', progress)
  window.addEventListener('scroll', progress, { passive: true })
  window.addEventListener('pagehide', remember)
})
function beforeNavigate() {
  if (gallery.value?.preview) {
    gallery.value.preview = false
    return false
  }
  if (settings.value.open) {
    settings.value.close()
    return false
  }
  remember()
}
onBeforeRouteLeave(beforeNavigate)
onBeforeRouteUpdate(beforeNavigate)
onBeforeUnmount(() => {
  layout.disconnect()
  window.removeEventListener('resize', progress)
  clearTimeout(delay)
  window.removeEventListener('scroll', progress)
  window.removeEventListener('pagehide', remember)
})
</script>

<template>
  <main class="reading">
    <header class="reader-bar">
      <button class="icon" aria-label="返回" @click="back"><ChevronLeft /></button>
      <router-link to="/" class="back-title" aria-label="回到首页">{{
        story.series || story.title
      }}</router-link>
      <button v-if="story.series" class="icon" aria-label="目录" @click="show('目录')"><List /></button>
      <button class="icon" aria-label="阅读设置" @click="show('阅读设置')"><Type /></button>
      <button class="icon" aria-label="收藏本篇" :aria-pressed="saved" @click="save(id)"><Bookmark /></button>
      <span class="track" :style="{ transform: 'scaleX(' + ratio + ')' }" />
    </header>

    <article>
      <header class="byline">
        <div class="rubric">
          <span>{{ story.world }}</span
          ><span>{{ story.number || story.form }}</span>
        </div>
        <h1>{{ story.title }}</h1>
        <small>{{ story.author }} · {{ story.count.toLocaleString('zh-CN') }} 字 · AI 创作</small>
      </header>
      <div class="game-page">
        <div class="prose-reading-plane" ref="page" :style="{ '--experience-prose-size': shelf.size + 'px' }">
          <template v-for="(line, i) in story.lines" :key="i">
            <p :id="'line-' + i" class="prose">{{ line }}</p>
            <figure v-if="art && i === (story.after ?? story.lines.length - 1)" class="plate">
              <button class="expand" @click="gallery.zoom(0)" :aria-label="'放大插画《' + art.title + '》'">
                <img :src="art.src" width="1536" height="1024" :alt="art.alt" />
                <span><Expand /></span>
              </button>
              <figcaption>
                <strong>{{ art.title }}</strong
                ><small>插画 · {{ art.artist }} · AI 创作</small>
              </figcaption>
              <p v-if="art.caption">{{ art.caption }}</p>
            </figure>
          </template>
        </div>
      </div>
    </article>

    <section v-if="followups.length" class="continuations" aria-label="接着读">
      <router-link
        v-for="({ item, label }, index) of followups"
        :key="item.id"
        :to="resume(item.id)"
        class="response"
        :class="{ secondary: index > 0 }"
      >
        <div class="rubric">
          <span>{{ label }}</span
          ><span v-if="item.number">{{ item.number }}</span>
        </div>
        <div class="row">
          <h2>{{ item.title }}</h2>
          <ArrowRight />
        </div>
        <p v-if="index === 0">{{ item.extract }}</p>
      </router-link>
    </section>
    <footer class="colophon">
      <router-link v-if="story.original" :to="read(story.original)"
        >出自《{{ stories[story.original].title }}》</router-link
      >
      <router-link to="/">回到首页</router-link>
    </footer>

    <ReaderGallery v-if="art" ref="gallery" :pictures="pictures" :row="{ author: art.artist, policy: {} }" />
    <dialog ref="settings" class="reading-dialog" :aria-label="panel" @click.self="settings.close()">
      <div>
        <div class="row">
          <h2>{{ panel }}</h2>
          <button class="icon" aria-label="关闭" @click="settings.close()"><X /></button>
        </div>
        <Preferences v-if="panel === '阅读设置'" />
        <nav v-else>
          <router-link
            v-for="chapter of series"
            :key="chapter.id"
            :to="read(chapter.id)"
            class="book"
            @click="settings.close()"
          >
            <span>{{ chapter.number }}&emsp;{{ chapter.title }}</span>
          </router-link>
        </nav>
      </div>
    </dialog>
  </main>
</template>
