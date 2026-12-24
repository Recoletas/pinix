<script setup>
import { computed, ref, onMounted, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  back,
  follow,
  following,
  fromProgress,
  readLink,
  write,
  menu,
  notice,
  api,
  signedIn,
  preview,
  options,
} from './state'
import { isTopic } from '../../community/content.mjs'
import { byReply, highlight } from './topicVisits'
import { scopeLabel, sourceOf } from './worldScene'
import Sheet from './Sheet.vue'
import InkIcon from './InkIcon.vue'
import WorldScene from './WorldScene.vue'
import WorldHeader from './WorldHeader.vue'
import WorldLead from './WorldLead.vue'
import WorldWorks from './WorldWorks.vue'
import WorldThreads from './WorldThreads.vue'
import Feature from './Feature.vue'

const props = defineProps({
  book: Object,
  archive: Object,
  memory: Object,
  through: Object,
  moment: Object,
  creations: Array,
})
defineEmits(['switch', 'range'])
const route = useRoute(),
  router = useRouter()
const id = props.book.id
const book = computed(() => props.book)
const chapters = computed(() => props.book.chapters)
const at = computed(() => props.through?.id || fromProgress(props.book))
const hasArchive = computed(
  () => !!props.archive.objects.length || (!options.pure && !!props.archive.pictures.length),
)
const topics = computed(() => props.creations.filter(isTopic).sort(byReply))
const tabs = computed(() =>
  ['首页', hasArchive.value && '档案', (topics.value.length || !preview.value) && '讨论'].filter(Boolean),
)
const tab = ref('首页')
const scene = ref(),
  lead = ref(),
  threads = ref(),
  works = ref()
const catalog = ref(false)
const branch = ref(null)
const related = computed(() => {
  const entry = scene.value?.entry
  if (!entry || scene.value?.lookup) return []
  return props.creations.filter((w) => w.characters.includes(entry.id) || w.related?.includes(entry.id))
})
const sameChapter = computed(() => {
  const chapter = props.moment?.chapter?.id
  if (!chapter) return
  const local = topics.value.filter(
    (w) => w.id !== props.moment.response?.id && sourceOf(w, props.book)?.chapter.id === chapter,
  )
  return highlight(local) || local[0]
})
const stories = computed(() => {
  const b = branch.value
  if (b)
    return props.creations.filter(
      (item) =>
        item.parent?.id === b.parent &&
        (item.parent.version === b.v || item.parent.currentVersion === b.v) &&
        (item.plot?.chapter || item.parent.chapter) === b.chapter,
    )
  return props.creations
    .filter((w) => !isTopic(w) && w.id !== props.moment?.response?.id)
    .sort((a, b) => Number(b.featured) - Number(a.featured))
})
const branches = computed(() => {
  const counts = {}
  for (const item of props.creations) {
    const ch = sourceOf(item, book.value)?.chapter.id
    if (ch) counts[ch] = (counts[ch] || 0) + 1
  }
  return counts
})
const unavailable = ref(false)
async function select(label, reset = false) {
  if (!tabs.value.includes(label)) label = '首页'
  const memory = props.memory
  if (label === tab.value && label === '档案' && reset) scene.value?.directory()
  memory.positions[tab.value] = window.scrollY
  tab.value = memory.page = label
  unavailable.value = false
  await nextTick()
  window.scrollTo(0, reset ? 0 : memory.positions[label] || 0)
}
async function inspect(o) {
  await select('档案')
  if (o.kind === 'place' && props.archive.map && !options.pure && Number.isFinite(o.x))
    scene.value?.showMap(o.id)
  else scene.value?.pick(o.id)
}
async function search() {
  if (!hasArchive.value) return router.push({ path: '/search', query: { world: id } })
  if (tab.value !== '档案') await select('档案')
  scene.value?.toggleLookup()
}
function unwind() {
  if (catalog.value || threads.value?.opened || lead.value?.opened) return false
  if (tab.value === '档案' && scene.value?.back()) return true
  if (branch.value) {
    branch.value = null
    return true
  }
  return false
}
function leave() {
  if (!unwind()) back('/worlds')
}
function showWorks(query) {
  catalog.value = false
  branch.value = query?.parent ? query : null
  nextTick(() => works.value?.$el.scrollIntoView({ block: 'start' }))
}
async function enter() {
  const { object } = route.params
  const { tab: old } = route.query
  const archive = object || old === '档案'
  const initial = archive ? '档案' : old === '讨论' ? '讨论' : old ? '首页' : props.memory.page
  tab.value = tabs.value.includes(initial) ? initial : '首页'
  if (object && !props.archive.objects.some((o) => o.id === object)) unavailable.value = true
  await nextTick()
  if (old === '原作') catalog.value = true
  if (old === '二创') showWorks(route.query)
  if (archive && route.hash === '#places') scene.value?.showMap()
}
onMounted(enter)
watch(() => route.fullPath, enter)
watch(tabs, (t) => {
  if (!t.includes(tab.value)) select('首页', true)
})
defineExpose({ back: unwind })
function createFromWorld(intent = 'write', o) {
  if (!book.value) return
  const currentAt = at.value || ''
  if (o?.kind === 'person') {
    write({
      world: id,
      mode: 'viewpoint',
      kind: intent === 'draw' ? 'illustration' : 'side_story',
      intent,
      characters: [o.id],
      at: currentAt,
      scenePrompt: o.visual || '',
    })
    return
  }
  if (o?.kind === 'place') {
    write({
      world: id,
      mode: 'free',
      kind: intent === 'draw' ? 'illustration' : 'side_story',
      intent,
      related: [o.id],
      at: currentAt,
      scenePrompt: o.visual || o.text?.slice(0, 200) || '',
    })
    return
  }
  write({ world: id, at: currentAt })
}
async function download(format, entry) {
  if (!signedIn()) return
  try {
    const { exportTavern } = await import('./files')
    const query = new URLSearchParams({ version: book.value.version })
    if (props.through) query.set('chapter', props.through.id)
    const result = await api('/tavern/' + id + '?' + query)
    await exportTavern(result, entry, format)
  } catch (e) {
    notice(e.message)
  }
}
</script>
<template>
  <WorldHeader
    :title="book.title"
    :active="tab"
    :tabs="tabs"
    @select="select($event, $event === tab)"
    @back="leave"
    @switch="$emit('switch')"
    @search="search"
    @more="menu(book)"
  >
    <button v-if="chapters.some((c) => c.read)" class="range" aria-label="查看范围" @click="$emit('range')">
      <span>{{ through?.title || scopeLabel(chapters) }}</span
      ><InkIcon name="caret-down" />
    </button>
  </WorldHeader>
  <p v-if="unavailable" class="section muted">当前阅读范围内没有这份档案。</p>
  <template v-if="tab === '首页'">
    <div class="section main-story">
      <WorldLead
        ref="lead"
        :book="book"
        :moment="moment"
        :archive="archive"
        @directory="catalog = true"
        @pick="inspect"
      />
      <section v-if="sameChapter" class="same-chapter">
        <button @click="select('讨论')">
          {{
            sourceOf(sameChapter, book).paragraph != null &&
            sourceOf(sameChapter, book).paragraph === moment.paragraph
              ? '这段的讨论'
              : '同章讨论'
          }}<InkIcon name="caret-right" />
        </button>
        <WorldThreads :items="[sameChapter]" :book="book" brief />
      </section>
    </div>
    <WorldWorks ref="works" :archive="archive" :stories="stories" :branch="branch" @clear="branch = null" />
    <button v-if="book.policy.fork && !preview" class="section contribute" @click="createFromWorld()">
      <InkIcon name="note-pencil" />参与创作
    </button>
  </template>
  <section v-else-if="tab === '档案'" class="section archive">
    <WorldScene
      ref="scene"
      id="places"
      directory
      :initial="route.params.object"
      :book="book"
      :archive="archive"
      :memory="memory"
      :moment="moment"
    >
      <template #actions="{ entry }">
        <div v-if="!preview" class="record-actions">
          <button v-if="entry.kind === 'person'" @click="follow('character', id + ':' + entry.id)">
            {{ following('character', id + ':' + entry.id) ? '已关注' : '关注角色' }}
          </button>
          <template v-if="book.policy.fork && ['person', 'place'].includes(entry.kind)">
            <button @click="createFromWorld('write', entry)">
              <InkIcon name="note-pencil" />{{ entry.kind === 'person' ? '以 TA 的视角创作' : '在此地写故事' }}
            </button>
            <button @click="createFromWorld('draw', entry)">
              {{ entry.kind === 'person' ? '画人物' : '为这里画一幅画' }}
            </button>
          </template>
        </div>
        <details v-if="!preview && book.policy.tavern && entry.kind === 'person'">
          <summary>导出角色卡</summary>
          <div class="actions">
            <button @click="download('v3', entry)">V3 · JSON</button>
            <button @click="download('v2', entry)">V2 · JSON</button>
            <button @click="download('png', entry)">V3 · PNG</button>
          </div>
        </details>
      </template>
    </WorldScene>
    <button v-if="book.policy.tavern && !through && !preview" class="quiet" @click="download('lore')">
      导出已读世界书
    </button>
    <h3 v-if="related.length">相关作品</h3>
    <Feature v-for="item of related" :key="item.id" :item="item" inside />
  </section>
  <WorldThreads v-else ref="threads" class="section" :book="book" :items="topics">
    <template v-if="!preview">
      <button @click="write({ world: id, kind: 'discussion', at: through?.id })"><InkIcon name="note-pencil" />写讨论</button>
      <button v-if="book.policy.fork" @click="write({ world: id, kind: 'prompt', at: through?.id })">
        出个命题
      </button>
    </template>
  </WorldThreads>
  <Sheet :show="catalog" title="目录" stretch @close="catalog = false">
    <div v-for="(ch, i) in chapters" :key="ch.id" class="chapter row">
      <router-link class="row spacer" :to="readLink(book, ch.id, book.version)">
        <span>{{ i + 1 }}&emsp;{{ ch.title || '未读章节' }}</span
        ><InkIcon v-if="ch.read" name="check" />
      </router-link>
      <button
        v-if="branches[ch.id]"
        class="muted"
        @click="showWorks({ parent: id, v: book.version, chapter: ch.id })"
      >
        {{ branches[ch.id] }} 篇二创
      </button>
    </div>
  </Sheet>
</template>
<style scoped>
.pinix .range {
  color: var(--text-secondary);
  font-size: 12px;
  gap: 3px;
  min-width: 0;
  flex: 1;
  margin-left: auto;
  padding: 0;
  justify-content: flex-end;
}
.range span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.range svg,
.same-chapter svg {
  width: 14px;
  height: 14px;
}
.pinix .main-story,
.pinix .archive {
  padding-block: 0 12px;
}
.same-chapter {
  margin-top: 16px;
  border-top: 1px solid var(--hairline-soft);
}
.same-chapter button {
  width: 100%;
  padding: 0;
  justify-content: space-between;
  font-weight: 600;
}
.same-chapter :deep(article) {
  padding-top: 0;
}
.contribute {
  margin: 0 var(--gutter) 18px;
}
.record-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 14px;
}
.record-actions button {
  font-size: 14px;
  padding: 0;
}
.chapter {
  border-bottom: 1px solid var(--hairline-soft);
}
.chapter a {
  min-height: 54px;
}
.chapter svg {
  width: 16px;
  height: 16px;
}
</style>
