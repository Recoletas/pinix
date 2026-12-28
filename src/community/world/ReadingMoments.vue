<script>
const views = new Map()
</script>
<script setup>
import { worldView } from './public/worldView'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { data, readingScope, temporary } from '../shell/runtime/scope'
import { ui, back } from '../shell/runtime/navigation'
import { useArchiveRange } from './public/useArchiveRange'
import { refresh } from '../shell/runtime/session'
import { lastRead, editorialOrder, storyWorld, startReading } from '../reading/public/readingChannels'
import { readingMoments } from '../../services/community/readingMoments'
import { useSceneBack } from './worldScene'
import Sheet from '../shell/ui/Sheet.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
const World = defineAsyncComponent(() => import('./World.vue'))
import { showInArchive } from './public/worldChoice'
import { circleLink } from '../../../community/fandoms.mjs'
const Fandom = defineAsyncComponent(() => import('./Fandom.vue'))
const PrivateWorld = defineAsyncComponent(() => import('../studio/public/PrivateWorld.vue'))
import WorldPicker from './WorldPicker.vue'

const route = useRoute(),
  router = useRouter()
const scene = ref()
const scope = computed(() => readingScope() + ':' + temporary.value)
const circle = computed(() => route.params.name)
const privateId = computed(() => route.params.privateId)
const picker = ref(''),
  choices = ref(),
  start = ref()
const books = computed(() => {
  const visible = data.value.feed.filter((w) => storyWorld(w) && data.value.worlds[w.id])
  // Keep the atlas in the same place after reading. Only the switcher orders by recency.
  return visible.sort(
    (a, b) => editorialOrder(b) - editorialOrder(a)
      || (a.source && b.source && Date.parse(b.date) - Date.parse(a.date))
      || a.title.localeCompare(b.title, 'zh-CN'),
  )
})
// Old links and saved bookmarks can still address a standalone plate as a world.
watch(() => data.value.feed.find(w => w.id === route.params.id), work => {
  if (!work || storyWorld(work)) return
  router.replace(work.id === work.world ? startReading(work).link : '/world/' + work.world)
}, { immediate: true })
const recent = computed(() => [...books.value].sort((a, b) => lastRead(b) - lastRead(a)))
const book = computed(() => books.value.find((w) => w.id === route.params.id))
const { read, current, archive, error, retry, setRange } = useArchiveRange(book)
const identity = computed(() =>
  JSON.stringify([
    scope.value,
    circle.value,
    book.value?.id,
    book.value?.version,
    read.value.map((c) => c.id),
    current.value?.id,
    route.params.object,
  ]),
)
// Remember identifiers and the map camera, never quotes, signed media or full records.
const memory = computed(() => {
  const key = identity.value
  if (!views.has(key)) {
    if (views.size >= 12) views.delete(views.keys().next().value)
    views.set(key, worldView())
  }
  return views.get(key)
})
const creations = computed(() =>
  current.value
    ? archive.value?.works || []
    : data.value.feed.filter((w) => w.world === book.value.id && w.id !== w.world),
)
const visibleBook = computed(() => {
  if (!current.value) return book.value
  const card = archive.value?.book
  if (!card) return
  const end = card.chapters.findIndex((c) => c.id === current.value.id)
  return { ...card, chapters: card.chapters.slice(0, end + 1) }
})
const moment = computed(() => {
  if (!archive.value) return
  const { id } = book.value
  return readingMoments(
    {
      feed: [visibleBook.value, ...creations.value],
      progress: data.value.progress,
      worlds: { [id]: archive.value },
    },
    id,
    current.value?.id,
  )[0]
})
function showCircle(name) {
  picker.value = ''
  return router.push(circleLink(name))
}
function showPrivate(id) {
  picker.value = ''
  return showInArchive(router, id)
}
function choose(id) {
  picker.value = ''
  return router.push({ path: '/world/' + encodeURIComponent(id), state: { worldLanding: 'home' } })
}
function range(at = '') {
  picker.value = ''
  const previous = memory.value
  setRange(at)
  if (previous !== memory.value && previous.page === '档案') {
    const { page, selection, tab, place } = previous
    Object.assign(memory.value, { page, selection, tab, place })
  }
  window.scrollTo(0, 0)
}
const activeScene = computed(() => scene.value || start.value)
useSceneBack(activeScene, () => picker.value)
</script>
<template>
  <main class="moments">
    <Fandom
      v-if="circle"
      ref="scene"
      :key="circle"
      :circle-name="circle"
      :memory="memory"
      @switch="picker = '切换世界'"
    />
    <PrivateWorld
      v-else-if="privateId"
      :key="privateId"
      ref="scene"
      :book-id="privateId"
      :entry-id="route.query.entry"
      @removed="router.replace('/worlds')"
      @switch="picker = '切换世界'"
    />
    <template v-else-if="book">
      <World
        v-if="archive"
        :key="identity"
        ref="scene"
        :book="visibleBook"
        :archive="archive"
        :creations="creations"
        :moment="moment"
        :through="current"
        :memory="memory"
        @page="memory.page = $event"
        @switch="picker = '切换世界'"
        @range="picker = '查看范围'"
      />
      <p v-else-if="error" class="empty" role="alert">
        {{ error }} <button @click="retry++">重试</button> <button @click="range()">全部已读</button>
      </p>
      <p v-else class="empty" role="status">正在读取本章资料…</p>
    </template>
    <template v-else>
      <header class="bar start">
        <button v-if="route.params.id" aria-label="返回" @click="back('/worlds')">
          <InkIcon name="caret-left" />
        </button>
        <h1 class="spacer">
          <button aria-label="切换世界" @click="picker = '切换世界'">
            世界<InkIcon name="caret-down" />
          </button>
        </h1>
        <router-link to="/search" aria-label="搜索"><InkIcon name="magnifying-glass" /></router-link>
        <button v-if="!temporary" aria-label="新建世界" @click="start.createWorld()">
          <InkIcon name="plus" />
        </button>
      </header>
      <p v-if="route.params.id && ui.ready" class="section muted">这部作品暂时无法访问。</p>
      <p v-if="ui.problem" class="section muted">暂时无法连接社区。<button @click="refresh">重试</button></p>
      <WorldPicker
        ref="start"
        index
        @switch="picker = '切换世界'"
        :books="books"
        @choose="choose"
        @private="showPrivate"
        :private-id="privateId"
        :circle="circle"
        @circle="showCircle"
      />
    </template>
    <Sheet :show="!!picker" :title="picker" :go-back="choices?.back" stretch @close="picker = ''">
      <WorldPicker
        ref="choices"
        v-if="picker === '切换世界'"
        :books="recent"
        :selected="book?.id"
        @choose="choose"
        @private="showPrivate"
        :private-id="privateId"
        :circle="circle"
        @circle="showCircle"
      />
      <div v-else-if="book" class="actions">
        <button @click="range()">
          <span class="spacer">全部已读</span><InkIcon v-if="!current" name="check" />
        </button>
        <button v-for="ch of read" :key="ch.id" @click="range(ch.id)">
          <span class="spacer">{{ ch.title }}</span
          ><InkIcon v-if="current?.id === ch.id" name="check" />
        </button>
      </div>
    </Sheet>
  </main>
</template>
<style scoped>
.moments .start {
  height: calc(64px + var(--safe-top));
  padding-inline: var(--gutter) calc(var(--gutter) - 11px);
}
.start a {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
}
.start h1 button {
  padding: 0;
  gap: 9px;
  min-height: 48px;
}
.start h1 svg {
  color: var(--text-secondary);
  width: 14px;
}
.start h1 {
  font: 760 27px/1.35 var(--book-type);
}
</style>
