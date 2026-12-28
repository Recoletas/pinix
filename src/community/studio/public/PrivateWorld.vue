<script setup>
import { recent } from '../../../services/writing/manuscriptIndex'
import { graphView } from '../../world/public/worldView'
import { computed, defineAsyncComponent, nextTick, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { library, keyFor } from '../../../services/writing/privateLibrary'
import { openArchive, entryDetails, saveCard, types } from '../../../services/writing/manuscriptWorld'
import { locatePassage, namesOf } from '../../../services/writing/worldPassages'
import { locationFor, nextChapterTitle, displayDate } from './locations'
import { setPrivateMap } from '../../../services/writing/privateAtlas'
import { back as goBack } from '../../shell/runtime/navigation'
import { options } from '../../shell/runtime/theme'
import { pickedImage } from '../../shell/runtime/media'
import { publicKinds } from '../../../../shared/publicManuscript'
import { worldGraph } from '../../../services/community/worldGraph'
import RelationGraph from '../../world/public/RelationGraph.vue'
import WorldHeader from '../../world/public/WorldHeader.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import Sheet from '../../shell/ui/Sheet.vue'
import WorldEntryForm from '../world/WorldEntryForm.vue'
import CollectNote from '../editor/CollectNote.vue'
import Pictures from '../editor/Pictures.vue'
import '../writing.css'

const PrivateAtlas = defineAsyncComponent(() => import('../world/PrivateAtlas.vue'))
const ComicDesk = defineAsyncComponent(()=>import('../art/ComicDesk.vue'))
const props = defineProps({ bookId: String, entryId: String })
const comics = shallowRef([])
const pages = computed(()=>comics.value.filter(h=>!current.value || h.links.some(l=>l.refType==='worldbook-entry'&&l.refId===current.value.id)))
async function updatePages() {
  comics.value = (await library.list()).filter(h=>h.kind==='comic'&&h.bookId===props.bookId)
}
async function closePanel(){
  if(panel.value==='comic' && editor.value && !(await editor.value.flush())) return
  show('')
  await updatePages()
}
const emit = defineEmits(['switch', 'removed'])
const router = useRouter()
const world = shallowRef(),
  current = computed(() => world.value?.entries.find((e) => e.id === props.entryId)),
  selected = shallowRef()
const section = ref('首页'),
  tab = computed(() => current.value ? '档案' : section.value),
  panel = ref(''),
  query = ref(''),
  search = ref(),
  editor = ref()
const busy = ref(false),
  error = ref('')
const ordered = computed(() =>
  [...world.value.entries].sort((a, b) => b.metadata?.updatedAt - a.metadata?.updatedAt),
)
const entries = computed(() =>
  ordered.value.filter((e) =>
    [...namesOf(e), e.author_notes, e.open_questions, e.content]
      .join(' ')
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
)
const notes = computed(() =>
  world.value.notes
    .filter((n) => n.ideaBookId === props.bookId || !n.ideaBookId)
    .sort((a, b) => Number(!!b.ideaBookId) - Number(!!a.ideaBookId) || recent(b) - recent(a)),
)
const last = computed(() => [...world.value.chapters].sort((a, b) => recent(b) - recent(a))[0])
const diagram = ref()
const memory = graphView()
const camera = {}
const input = ref(), map = ref(), pinBusy = ref(false)
const preferMap = ref(false)
const hasLocations = computed(() => world.value.entries.some(o => o.type === 'location'))
const mapped = computed(() => world.value.atlas && (!graph.value || preferMap.value))
const graph = computed(() => worldGraph({
  objects: ordered.value.map((e) => ({
    id: e.id, name: e.name, kind: publicKinds[e.type] || 'concept',
    related: e.links, text: excerpt(e),
  })),
}))
const neighbours = computed(() => ordered.value.filter((o) => graph.value?.nearby.get(current.value?.id)?.has(o.id)))
function viewGraph() {
  preferMap.value = false
  memory.focus(current.value?.id)
  select('首页')
}
const lead = computed(() => ordered.value[0])
const active = computed(() => (tab.value === '首页' ? lead.value : current.value))
const origin = computed(() => world.value.notes.find((n) => n.id === active.value?.metadata?.pinixNote?.id))
const sourceText = computed(() =>
  origin.value.revision === active.value.metadata.pinixNote.revision
    ? displayDate(origin.value)
    : origin.value.preview || '图片速记',
)
const questions = computed(() => ordered.value.filter((e) => e.open_questions).slice(0, 3))
const reference = computed(() => world.value.photos.filter((p) => p.hash === current.value?.referenceHash))
const excerpt = (e) => e.author_notes || e.content || e.appearance
const heading = computed(
  () =>
    ({
      edit: current.value ? '编辑设定' : '新建设定',
      more: '私人世界',
      pick: '从速记选',
      collect: editor.value?.title || '收为设定',
      comic: editor.value?.title || '漫画',
    })[panel.value],
)

async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function load() {
  world.value = await openArchive(props.bookId)
  await updatePages()
}
onMounted(() => run(load))
async function view(item) {
  await router.push({ query: { entry: item.id } })
  window.scrollTo(0, 0)
}
function select(label) {
  query.value = ''
  section.value = label
  if (props.entryId) {
    if (history.state?.back === router.currentRoute.value.path) router.back()
    else router.replace({ query: {} })
  }
  window.scrollTo(0, 0)
}
function find() {
  select('档案')
  nextTick(() => search.value?.focus())
}
function collect(note) {
  selected.value = note
  show('collect')
}
function show(name) {
  panel.value = name
  error.value = ''
}
function back() {
  if (panel.value || current.value) return false
  if (diagram.value?.back() || map.value?.back()) return true
  if (query.value) {
    query.value = ''
    return true
  }
  return false
}
defineExpose({ back })
async function saved(entryId) {
  await load()
  if (entryId && entryId !== props.entryId) await view({ id: entryId })
  show('')
  window.scrollTo(0, 0)
}
function write() {
  run(async () => {
    const chapter =
      last.value ||
      (await library.append(props.bookId, nextChapterTitle([]), world.value.target.bookRevision))
    await router.push({
      path: locationFor(chapter),
      query: last.value ? {} : { new: '1' },
      state: { fromArchive: true },
    })
  })
}
function jump({ chapter, match: { start, end, revision } }) {
  return router.push({
    path: locationFor(chapter),
    state: { fromArchive: true, passage: { key: chapter.key, start, end, revision } },
  })
}
function source() {
  run(async () => {
    const anchor = active.value.privateSource
    const ch = await library.read(keyFor('chapter', anchor.chapterId, props.bookId))
    const match = locatePassage(ch.value, anchor)
    if (!match) throw Error('原文已改动，无法准确定位。')
    await jump({ chapter: ch, match })
  })
}
function pickMap() {
  show('')
  input.value.click()
}
async function changeMap(file) {
  if (file && !file.size) return
  input.value.value = ''
  show('')
  if (world.value.atlas && (!file || world.value.atlas.nodes.length)) {
    try {
      await showConfirmDialog({
        title: file ? '更换地图' : '移除地图',
        message: '原底图和上面的标记会移除。地点设定仍会保留。',
        confirmButtonText: file ? '更换' : '移除',
      })
    } catch { return }
  }
  await run(async () => {
    await setPrivateMap(world.value, file ? await pickedImage(file) : null)
    preferMap.value = !!file
    await load()
    if (file) select('首页')
  })
}
async function remove() {
  show('')
  try {
    await showConfirmDialog({
      title: '删除私人世界',
      message: '删除「' + world.value.title + '」及其中的设定和画页？原速记会保留。',
      confirmButtonText: '删除',
    })
  } catch {
    return
  }
  run(async () => {
    await library.remove({
      kind: 'book',
      key: keyFor('book', props.bookId),
      revision: world.value.target.bookRevision,
    })
    emit('removed')
  })
}
</script>
<template>
  <WorldHeader
    :title="world?.title || '私人世界'"
    private-world
    :tabs="['首页', '档案']"
    :active="tab"
    @select="select"
    @back="back() || goBack('/worlds')"
    @switch="$emit('switch')"
    @search="find"
    @more="show('more')"
  />
  <input ref="input" type="file" hidden accept="image/jpeg,image/png,image/webp"
    @change="$event.target.files[0] && changeMap($event.target.files[0])" />
  <section class="private-body">
    <p v-if="error && !panel" role="alert">{{ error }} <button @click="$emit('switch')">切换世界</button></p>
    <template v-if="world">
      <template v-if="tab === '首页'">
        <template v-if="(graph || world.atlas) && !options.pure">
          <div class="row index-name">
            <strong>{{ mapped ? '地图' : '关系图' }}</strong>
            <button v-if="graph && world.atlas" :disabled="pinBusy" @click="preferMap = !mapped">
              <InkIcon :name="mapped ? 'graph' : 'map-trifold'" />{{ mapped ? '关系图' : '地图' }}
            </button>
            <button v-else-if="graph && hasLocations" @click="pickMap">
              <InkIcon name="map-trifold" />添加地图
            </button>
            <button v-else @click="select('档案')">全部设定<InkIcon name="caret-right" /></button>
          </div>
          <PrivateAtlas v-if="mapped" ref="map" :world="world" :memory="camera"
            @open="id => view({ id })" @busy="pinBusy = $event" @saved="camera.focus = $event; run(load)" />
          <RelationGraph v-else ref="diagram" :graph="graph" :memory="memory" @pick="id => view({ id })" />
        </template>
        <button v-else-if="lead" class="opening" @click="view(lead)">
          <small>{{ types[lead.type] || '设定' }}</small>
          <strong>{{ lead.name }}</strong>
          <span v-if="excerpt(lead)">{{ excerpt(lead) }}</span>
        </button>
        <div v-else class="opening">
          <strong>{{ last?.title || world.title }}</strong>
          <span v-if="last?.preview">{{ last.preview }}</span>
        </div>
        <div class="links">
          <button v-if="!graph && hasLocations && !world.atlas && !options.pure" @click="pickMap">
            <InkIcon name="map-trifold" />添加地图
          </button>
          <button class="action" @click="show('edit')"><InkIcon name="plus" />新建</button>
          <button v-if="notes.length" @click="show('pick')">从速记选</button>
          <button :disabled="busy" @click="write">{{ last ? '继续写' : '写一章' }}</button>
        </div>
        <router-link
          v-if="origin"
          class="entry"
          :to="{ path: locationFor(origin), state: { fromArchive: true } }"
        >
          <small>原速记</small><span class="spacer">{{ sourceText }}</span
          ><InkIcon name="caret-right" />
        </router-link>
        <button class="entry" @click="show('comic')"><InkIcon name="rows"/><span class="spacer">漫画</span><small v-if="pages.length">{{pages.length}} 页</small><InkIcon name="caret-right"/></button>
        <button v-if="lead?.privateSource" class="entry" @click="source">
          原文<InkIcon name="caret-right" />
        </button>
        <h3 v-if="questions.length">待定问题</h3>
        <button v-for="item in questions" :key="item.id" class="entry question" @click="view(item)">
          <span class="spacer">{{ item.open_questions }}</span
          ><small v-if="item.id !== lead.id">{{ item.name }}</small
          ><InkIcon name="caret-right" />
        </button>
      </template>
      <article v-else-if="current">
        <div class="row">
          <button @click="select('档案')"><InkIcon name="caret-left" />全部</button>
          <span class="spacer" />
          <button @click="show('edit')"><InkIcon name="pencil-line" />编辑</button>
        </div>
        <h2>{{ current.name }}</h2>
        <small>{{ [types[current.type], ...namesOf(current).slice(1)].filter(Boolean).join(' · ') }}</small>
        <template v-for="part of entryDetails(current).filter((p) => p.text)" :key="part.label">
          <h3>{{ part.label }}</h3>
          <p>{{ part.text }}</p>
        </template>
        <Pictures v-if="reference.length" :photos="reference" />
        <template v-if="neighbours.length">
          <div class="row index-name">
            <strong>关联设定</strong>
            <button v-if="!options.pure" @click="viewGraph"><InkIcon name="graph"/>关系图</button>
          </div>
          <button class="entry" v-for="other of neighbours" :key="other.id" @click="view(other)">
            <small>{{ types[other.type] }}</small>{{ other.name }}<span class="spacer" />
            <InkIcon name="caret-right" />
          </button>
        </template>
        <button class="entry" @click="show('comic')"><InkIcon name="rows"/><span class="spacer">{{pages.length?'漫画':'画成漫画'}}</span><small v-if="pages.length">{{pages.length}} 页</small><InkIcon name="caret-right"/></button>
        <router-link
          v-if="origin"
          class="entry"
          :to="{ path: locationFor(origin), state: { fromArchive: true } }"
        >
          <small>原速记</small><span class="spacer">{{ sourceText }}</span
          ><InkIcon name="caret-right" />
        </router-link>
        <small v-else-if="current.metadata?.pinixNote" class="entry">原速记已不在本机</small>
        <button v-if="current.privateSource" class="entry" @click="source">
          原文<InkIcon name="caret-right" />
        </button>
      </article>
      <template v-else>
        <div class="row search">
          <label class="searchbox spacer"
            ><InkIcon name="magnifying-glass" />
            <input ref="search" v-model="query" type="search" placeholder="查找设定" />
          </label>
          <button @click="show('edit')"><InkIcon name="plus" />新建</button>
        </div>
        <button v-if="!entries.length && notes.length" @click="show('pick')">
          从速记选<InkIcon name="caret-right" />
        </button>
        <button v-for="item in entries" :key="item.id" class="entry" @click="view(item)">
          <small>{{ types[item.type] || '设定' }}</small>
          <div class="spacer">
            <strong>{{ item.name }}</strong
            ><span>{{ excerpt(item) || item.open_questions }}</span>
          </div>
          <InkIcon name="caret-right" />
        </button>
        <p v-if="query && !entries.length" class="muted">未找到相关设定</p>
      </template>
    </template>
  </section>
  <Sheet :show="!!panel" :title="heading" :stretch="panel==='comic'" :go-back="editor?.back" @close="closePanel">
    <template v-if="editor?.back" #leading
      ><button @click="editor.back" aria-label="上一级"><InkIcon name="caret-left" /></button
    ></template>
    <p v-if="error" role="alert">{{ error }}</p>
    <ComicDesk v-if="panel==='comic'" ref="editor" :book-id="bookId" :world="world" :entry="current" :photo="reference[0]" :jump="jump" @exit="closePanel" @updated="updatePages"/>
    <WorldEntryForm
      v-else-if="panel === 'edit'"
      :world="world"
      :current="current"
      :seed="query.trim()"
      :busy="busy"
      @save="(form) => run(async () => saved(await saveCard(world, form)))"
    />
    <div v-else-if="panel === 'more' && world" class="writing-actions">
      <button v-if="!options.pure" :disabled="busy || pinBusy" @click="pickMap">
        <InkIcon name="map-trifold" />{{ world.atlas ? '更换地图' : '添加地图' }}
      </button>
      <button v-if="world.atlas" :disabled="busy || pinBusy" @click="changeMap(null)">
        <InkIcon name="trash" />移除地图
      </button>
      <button v-if="notes.length" @click="show('pick')"><InkIcon name="note-pencil" />从速记选</button>
      <button :disabled="busy" @click="write">
        <InkIcon name="pencil-line" />{{ last ? '继续写' : '写一章' }}
      </button>
      <button v-if="!last" class="danger" @click="remove">删除私人世界</button>
    </div>
    <template v-else-if="panel === 'pick'">
      <div class="writing-item" v-for="note of notes" :key="note.id">
        <button class="pick" @click="collect(note)">
          <span>{{ note.preview || '图片速记' }}</span
          ><small>{{ displayDate(note) }}</small>
        </button>
      </div>
    </template>
    <CollectNote
      v-else-if="panel === 'collect'"
      ref="editor"
      :archive="world"
      :note="selected"
      @saved="(_, id) => run(() => saved(id))"
      @back="show('pick')"
    />
  </Sheet>
</template>
<style scoped>
.private-body {
  padding: 12px var(--gutter) 32px;
  overflow-wrap: anywhere;
}
.opening {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 8px;
  padding: 18px 0;
}
.opening strong,
.private-body h2 {
  font: 700 28px/1.4 var(--book-type);
}
.opening span,
article p {
  white-space: pre-line;
  font: 18px/1.82 var(--font-body);
}
.opening span,
.entry span {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.index-name { min-height: 48px; }
.index-name strong { font: 680 18px/1.5 var(--book-type); }
.index-name button { font-size: 14px; color: var(--text-secondary); }
.author-map + .links, .connections + .links { margin-top: 18px; }
.links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 0 0 28px;
}
.links button,
.row button {
  padding: 0;
}
.links button.action {
  width: auto;
  border-radius: 24px;
  padding: 0 16px;
}
.private-body h2 {
  margin: 16px 0 4px;
}
.private-body h3 {
  margin: 26px 0 6px;
  font-size: 14px;
  color: var(--text-secondary);
}
.search {
  margin-bottom: 14px;
}
.entry {
  display: flex;
  justify-content: flex-start;
  width: 100%;
  align-items: center;
  gap: 14px;
  border-top: 1px solid var(--hairline-soft);
  padding: 16px 0;
  text-align: left;
}
.entry span {
  -webkit-line-clamp: 2;
  font-size: 14px;
  color: var(--text-secondary);
}
.entry svg {
  width: 16px;
}
.entry.question span {
  font-size: 16px;
  color: var(--text-primary);
}
.question small {
  max-width: 32%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
article p + .entry {
  margin-top: 24px;
}
</style>
