<script>
const views = new Map()
</script>
<script setup>
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { data, ui, readArchive, back, refresh } from './state'
import { lastRead } from './readingChannels'
import { readingMoments } from './readingMoments'
import { useSceneBack } from './worldScene'
import Sheet from './Sheet.vue'
import InkIcon from './InkIcon.vue'
import World from './World.vue'
import { choiceKey, rememberWorld } from './worldChoice'
const Fandom = defineAsyncComponent(() => import('./Fandom.vue'))
const PrivateWorld = defineAsyncComponent(() => import('./writing/PrivateWorld.vue'))
import WorldPicker from './WorldPicker.vue'

const route = useRoute(),
  router = useRouter()
const scene = ref()
const scope = computed(choiceKey)
const circle = ref(''),
  privateId = ref(''),
  entryId = ref(''),
  version = ref('')
const chosen = ref('')
const through = ref('')
const picker = ref(''),
  choices = ref(),
  start = ref()
const books = computed(() =>
  data.value.feed
    .filter((w) => w.id === w.world && data.value.worlds[w.id])
    .sort((a, b) => lastRead(b) - lastRead(a)),
)
const book = computed(() => {
  if (privateId.value || circle.value) return
  if (chosen.value) return books.value.find((w) => w.id === chosen.value)
  return books.value.find((w) => lastRead(w) > 0)
})
watch(
  [scope, () => route.params.id, () => route.params.name, () => route.query.book],
  () => {
    const saved = JSON.parse(sessionStorage.getItem(scope.value) || '{}')
    const direct = route.params.id || route.query.book || route.params.name
    circle.value = route.params.name || (!direct && saved.circle) || ''
    chosen.value = route.params.id || route.query.book || (!direct && saved.book) || ''
    if (route.params.name) rememberWorld({ circle: circle.value })
    privateId.value = direct ? '' : saved.privateId || ''
    entryId.value = direct ? '' : saved.entryId || ''
    version.value = direct ? '' : saved.version || ''
    through.value = direct ? '' : saved.through || ''
  },
  { immediate: true },
)
const read = computed(() => book.value?.chapters.filter((c) => c.read) || [])
const current = computed(() =>
  book.value?.version === version.value ? read.value.find((c) => c.id === through.value) : undefined,
)
const full = computed(() => data.value.worlds[book.value?.id])
const partial = shallowRef()
const error = ref('')
const archive = computed(() => (current.value ? partial.value?.result : full.value))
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
    views.set(key, { map: {}, positions: {} })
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
const retry = ref(0)
watch(
  [identity, full, retry],
  async (_, __, clean) => {
    if (partial.value?.identity !== identity.value) partial.value = null
    error.value = ''
    if (!current.value) return
    const controller = new AbortController()
    clean(() => controller.abort())
    try {
      const result = await readArchive(book.value, current.value.id, controller.signal)
      if (!controller.signal.aborted) partial.value = { identity: identity.value, result }
    } catch (e) {
      if (!controller.signal.aborted) {
        partial.value = null
        error.value = e.message
      }
    }
  },
  { immediate: true },
)
function showCircle(name) {
  rememberWorld({ circle: name })
  picker.value = ''
  if (route.path !== '/worlds' || route.query.book) return router.push('/worlds')
  privateId.value = chosen.value = through.value = ''
  circle.value = name
  window.scrollTo(0, 0)
}
function showPrivate(id) {
  rememberWorld({ privateId: id })
  picker.value = ''
  if (route.path !== '/worlds' || route.query.book) return router.push('/worlds')
  circle.value = chosen.value = entryId.value = through.value = ''
  privateId.value = id
  window.scrollTo(0, 0)
}
function choose(id, at = '') {
  const previous = memory.value
  const same = id === book.value?.id
  privateId.value = circle.value = ''
  chosen.value = id
  version.value = book.value?.version
  through.value = at
  if (same && previous !== memory.value && previous.page === '档案') {
    Object.assign(memory.value, {
      page: '档案',
      selection: previous.selection,
      tab: previous.tab,
      place: previous.place,
    })
  }
  rememberWorld({ book: id, through: at, version: version.value })
  if (!same && (route.path !== '/worlds' || route.query.book)) router.push('/worlds')
  picker.value = ''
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
      :entry-id="entryId"
      @removed="showPrivate('')"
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
        @switch="picker = '切换世界'"
        @range="picker = '查看范围'"
      />
      <p v-else-if="error" class="empty" role="alert">
        {{ error }} <button @click="retry++">重试</button> <button @click="choose(book.id)">全部已读</button>
      </p>
      <p v-else class="empty" role="status">正在读取本章资料…</p>
    </template>
    <template v-else>
      <header class="row start">
        <button v-if="route.params.id" aria-label="返回" @click="back('/worlds')">
          <InkIcon name="caret-left" />
        </button>
        <h1 class="spacer">世界</h1>
        <router-link to="/search" aria-label="搜索"><InkIcon name="magnifying-glass" /></router-link>
      </header>
      <p v-if="route.params.id && ui.ready" class="section muted">这部作品暂时无法访问。</p>
      <p v-if="ui.problem" class="section muted">暂时无法连接社区。<button @click="refresh">重试</button></p>
      <WorldPicker
        ref="start"
        :books="books"
        class="section"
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
        :books="books"
        :selected="book?.id"
        @choose="choose"
        @private="showPrivate"
        :private-id="privateId"
        :circle="circle"
        @circle="showCircle"
      />
      <div v-else-if="book" class="actions">
        <button @click="choose(book.id)">
          <span class="spacer">全部已读</span><InkIcon v-if="!current" name="check" />
        </button>
        <button v-for="ch of read" :key="ch.id" @click="choose(book.id, ch.id)">
          <span class="spacer">{{ ch.title }}</span
          ><InkIcon v-if="current?.id === ch.id" name="check" />
        </button>
      </div>
    </Sheet>
  </main>
</template>
<style scoped>
.start {
  padding: var(--safe-top) var(--gutter) 0;
  min-height: var(--bar-height);
}
.start h1 {
  font: 700 23px/1.4 var(--book-type);
}
.start a {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: -10px;
}
</style>
