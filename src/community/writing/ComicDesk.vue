<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { showConfirmDialog } from 'vant'
import InkIcon from '../InkIcon.vue'
import ComicStrips from '../ComicStrips.vue'
import { pickedImage, notice } from '../state'
import { library } from '../../services/writing/privateLibrary'
import { preparePhoto, photoReference } from '../../services/writing/privatePictures'
import { openArchive, types } from '../../services/writing/manuscriptWorld'
import {
  attachImage,
  bookPictures,
  cardLink,
  comicItems,
  markLink,
  passageLink,
} from '../../services/writing/comicDrafts'
import { useComicPage } from './useComicPage'

const ShotPicker = defineAsyncComponent(() => import('./ShotPicker.vue'))
const PanelSketch = defineAsyncComponent(() => import('./PanelSketch.vue'))
const picker = ref()

const props = defineProps({
  bookId: String,
  entry: Object,
  world: Object,
  chapter: Object,
  range: Object,
  photo: Object,
  apply: Function,
})
const emit = defineEmits(['exit', 'updated'])
const { row, page, current, stale, writing, pending, error, open, start, select, dirty, flush } =
  useComicPage(props.bookId)
const root = ref(),
  album = ref(),
  mode = ref('list'),
  loading = ref(true),
  heads = shallowRef([])
const world = shallowRef(props.world),
  libraryArt = shallowRef([]),
  urls = ref({})
const origin = computed(() => passageLink(props.chapter, props.range))
const related = (head) =>
  head.links.find((l) =>
    props.photo
      ? l.hash === props.photo.hash
      : props.entry
        ? l.refType === 'worldbook-entry' && l.refId === props.entry.id
        : props.chapter && l.refType === 'chapter' && l.refId === props.chapter.id,
  )
const made = computed(() => heads.value.slice().sort((a, b) => Number(!!related(b)) - Number(!!related(a))))
const sourceCard = computed(() => props.entry && cardLink(props.entry, world.value.target.worldRevision))
const index = computed(() => page.value?.panels.findIndex((p) => p.id === current.value.id))
const showList = () => {
  mode.value = 'list'
}
const title = computed(
  () =>
    ({
      list: '漫画',
      whole: page.value?.title,
      edit: '画格',
      images: '选图',
      archive: '关联档案',
      more: '画页',
      pair: '比较选图',
      proof: (index.value === 0 ? '第一格' : '第二格') + (picker.value?.proof ? ' · 对照' : ' · 试画'),
      shots: picker.value?.title || '分镜建议',
    })[mode.value],
)
let alive = true
function release() {
  alive = false
  for (const url of Object.values(urls.value)) URL.revokeObjectURL(url)
}
onBeforeUnmount(release)
function artwork(photo, blob) {
  if (alive && !urls.value[photo.hash]) urls.value[photo.hash] = URL.createObjectURL(blob)
}
async function loadPhotos(list) {
  for (const p of list) {
    if (!alive) break
    if (!urls.value[p.hash]) artwork(p, await library.readPhoto(p))
  }
}
const selectedPhoto = (id) => row.value.photos.find((p) => p.id === id)
const bound = computed(() => page.value.links.filter((l) => l.panelId === current.value.id))
const versions = computed(() => current.value.imageTakeIds.map(selectedPhoto).filter(Boolean))
const preview = computed(() =>
  page.value.panels.map((p) => ({
    ...p,
    url: urls.value[selectedPhoto(p.selectedTakeId)?.hash],
    crop: page.value.links.find((l) => l.panelId === p.id && l.refId === p.selectedTakeId)?.crop,
  })),
)
const focused = computed(() => preview.value[index.value])
const reference = computed(() => bound.value.find((l) => l.refType === 'image' && l.reference))
function change(next) {
  mode.value = next
  nextTick(() => {
    const box = root.value?.closest('.scroll')
    if (box) box.scrollTop = 0
  })
}
async function run(work) {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    await work()
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
async function refresh() {
  heads.value = await comicItems(props.bookId)
}
onMounted(async () => {
  try {
    world.value ||= await openArchive(props.bookId)
    await refresh()
    if (props.photo) await loadPhotos([props.photo])
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
})
function create(reference = false, options) {
  run(async () => {
    const created = await start({
      card: sourceCard.value,
      passage: origin.value,
      photo: props.photo,
      reference,
      title: props.entry?.name || props.chapter?.value.title || world.value.title,
      ...options,
    })
    change('edit')
    if (created) emit('updated')
  })
}
function resume(head, panelId) {
  run(async () => {
    await open(head, panelId)
    change('edit')
    await loadPhotos(row.value.photos)
  })
}
function edit(id) {
  select(id)
  change('edit')
}
function back() {
  if (mode.value === 'list') return emit('exit')
  if (mode.value === 'proof' && picker.value?.back()) return
  if (mode.value === 'shots') {
    if (!picker.value?.back()) change('list')
    return
  }
  if (mode.value === 'edit' || mode.value === 'whole')
    return run(async () => {
      if (!(await flush())) return
      await refresh()
      showList()
      emit('updated')
    })
  change('edit')
}
defineExpose({ title, back, flush })
function link(entry) {
  const found = bound.value.find((l) => l.refType === 'worldbook-entry' && l.refId === entry.id)
  if (found) unlink(found)
  else {
    markLink(page.value, current.value.id, cardLink(entry, world.value.target.worldRevision))
    dirty()
  }
}
function unlink(link) {
  page.value.links = page.value.links.filter((l) => l !== link)
  dirty()
}
function bindSource() {
  if (props.entry) markLink(page.value, current.value.id, sourceCard.value)
  if (origin.value) {
    page.value.links = page.value.links.filter(
      (l) => l.panelId !== current.value.id || l.refType !== 'chapter',
    )
    markLink(page.value, current.value.id, origin.value)
    stale.value = stale.value.filter((id) => id !== current.value.id)
  }
  dirty()
}
function addPhoto(photo, blob, panelId = current.value.id) {
  attachImage(row.value, panelId, photo)
  dirty(photo, blob)
  if (mode.value === 'images') change('edit')
}
async function saveCandidate(panelId, { photo, blob }) {
  if (!alive || panelId !== current.value.id) return false
  const selected = current.value.selectedTakeId
  attachImage(row.value, panelId, photo)
  current.value.selectedTakeId = selected
  artwork(photo, blob)
  if (!(await dirty(photo, blob))) return false
  notice('已存入本格候选')
  return true
}
async function selectPhoto(e) {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  await run(async () => {
    const panelId = current.value.id
    const blob = await pickedImage(file)
    const photo = await preparePhoto(blob)
    if (!alive) return
    artwork(photo, blob)
    addPhoto(photo, blob, panelId)
  })
}
function images() {
  run(async () => {
    libraryArt.value = await bookPictures(props.bookId)
    change('images')
    await loadPhotos(libraryArt.value)
  })
}
function choose(id) {
  current.value.selectedTakeId = id
  dirty()
  change('edit')
}
function framing() {
  const link = bound.value.find((l) => l.refType === 'image' && l.refId === current.value.selectedTakeId)
  if (!link) return
  const stops = ['', '50% 50%', '50% 0%', '50% 100%']
  link.crop = stops[(stops.indexOf(link.crop || '') + 1) % stops.length]
  dirty()
}
function reorder() {
  const [a, b] = page.value.panels
  ;[a.frame, b.frame] = [b.frame, a.frame]
  page.value.panels.reverse()
  dirty()
  change('whole')
}
function put() {
  run(async () => {
    if (!(await flush())) return
    const photo = photoReference(selectedPhoto(current.value.selectedTakeId))
    if (
      !(await props.apply((list) => ({
        photos: list.some((p) => p.hash === photo.hash) ? list : [...list, photo],
      })))
    )
      throw Error('原稿已变动，请重新打开。')
    notice('已加入本章配图')
    emit('exit')
  })
}
function remove() {
  run(async () => {
    if (!(await flush())) return
    const confirmed = await showConfirmDialog({
      title: '删除这页漫画？',
      message: '插画和原文会保留。',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    }).then(
      () => true,
      () => false,
    )
    if (!confirmed) return
    await library.remove({ key: row.value.key, revision: page.value.revision })
    await refresh()
    emit('updated')
    showList()
  })
}
const place = computed(() => bound.value.filter((l) => l.refType === 'chapter'))
const people = computed(() => bound.value.filter((l) => l.refType === 'worldbook-entry'))
const line = computed({
  get: () => current.value.dialogue[0]?.text || '',
  set: (value) => {
    if (!current.value.dialogue.length) current.value.dialogue.push({ speaker: '', text: '' })
    current.value.dialogue[0].text = value
    dirty()
  },
})
const refStatus = (l) =>
  world.value.entries.some(
    (e) =>
      e.id === l.refId && e.name === l.name && (e.appearance || e.content || '').slice(0, 240) === l.excerpt,
  )
    ? ''
    : ' · 待核对'
</script>
<template>
  <div ref="root" class="comic-desk" :class="{ 'in-page': mode !== 'list' }">
    <p v-if="error" role="alert">{{ error }} <button v-if="pending" @click="flush">重试保存</button></p>
    <ShotPicker
      v-if="mode === 'shots'"
      ref="picker"
      :loading="loading"
      :chapter="chapter"
      :origin="origin"
      :card="sourceCard"
      :world="world"
      @use="create(true, $event)"
    />
    <PanelSketch
      v-else-if="mode === 'proof'"
      ref="picker"
      :row="row"
      :panel="focused"
      :previous="preview[index - 1]"
      :stale="stale.includes(current.id)"
      :links="bound"
      :world="world"
      :save="flush"
      :accept="saveCandidate"
    />
    <template v-else-if="mode === 'list'">
      <div v-if="photo" class="first-art"><img :src="urls[photo.hash]" alt="原插画" /></div>
      <p v-else-if="origin || entry" class="extract">
        {{ origin?.excerpt || entry.appearance || entry.content || entry.name }}
      </p>
      <div class="paper-actions">
        <button class="action" :disabled="loading" @click="create(false)">
          <InkIcon name="plus" />{{ photo ? '用作首格' : '新建两格' }}
        </button>
        <button v-if="photo" :disabled="loading" @click="create(true)">仅作参考</button>
        <button v-if="entry || origin" :disabled="loading" @click="change('shots')">
          <InkIcon name="rows" />分镜建议
        </button>
      </div>
      <h3 v-if="made.length">本书画页</h3>
      <div v-for="head in made" :key="head.id" class="item">
        <button class="book" @click="resume(head)">
          <strong>{{ head.title }}</strong>
          <small
            >{{ head.images.length ? head.images.length + ' 张图' : '分镜'
            }}{{ head.sequenceTitle ? ' · ' + head.sequenceTitle : '' }}</small
          >
        </button>
        <button v-if="related(head)" class="target" @click="resume(head, related(head).panelId)">
          第 {{ head.panels.indexOf(related(head).panelId) + 1 }} 格
        </button>
        <button class="resume" aria-label="继续画" @click="resume(head)">
          <InkIcon name="caret-right" />
        </button>
      </div>
    </template>
    <template v-else-if="mode === 'whole'">
      <ComicStrips :panels="preview" :selected="current.id" editable @pick="edit" />
      <div class="paper-actions">
        <button @click="change('edit')">继续画</button
        ><button @click="reorder"><InkIcon name="arrows-down-up" />交换顺序</button>
      </div>
    </template>
    <template v-else-if="mode === 'images'">
      <button :disabled="loading" @click="album.click()"><InkIcon name="image" />从相册添加</button>
      <h3 v-if="libraryArt.length">本书插画</h3>
      <div class="choose-art">
        <button
          v-for="(p, i) in libraryArt"
          :key="p.hash"
          :aria-label="'使用本书插画 ' + (i + 1)"
          @click="addPhoto(p)"
        >
          <img v-if="urls[p.hash]" :src="urls[p.hash]" alt="" />
        </button>
      </div>
    </template>
    <section v-else-if="mode === 'pair'">
      <button v-for="(p, i) in versions" :key="p.id" class="compare" @click="choose(p.id)">
        <img :src="urls[p.hash]" alt="" />
        <span
          >方案 {{ i + 1
          }}<small>{{ current.selectedTakeId === p.id ? '当前选图' : '用这一张' }}</small></span
        >
      </button>
    </section>
    <section v-else-if="mode === 'archive'">
      <button
        v-for="card in world.entries"
        :key="card.id"
        class="item"
        :aria-pressed="people.some((l) => l.refId === card.id)"
        @click="link(card)"
      >
        <small>{{ types[card.type] }}</small
        ><span>{{ card.name }}</span>
        <InkIcon v-if="people.some((l) => l.refId === card.id)" name="check" />
      </button>
      <button class="action" @click="change('edit')">完成</button>
    </section>
    <section v-else-if="mode === 'more'">
      <label>画页名称<input v-model="page.title" maxlength="90" @input="dirty()" /></label>
      <div class="stack">
        <button @click="reorder"><InkIcon name="arrows-down-up" />交换两格顺序</button>
        <button v-if="apply && current.selectedTakeId" @click="put">
          <InkIcon name="image-square" />单独放入本章配图
        </button>
        <button v-if="current.selectedTakeId" @click="choose(null)">留空这一格</button>
        <button class="danger" @click="remove">删除画页</button>
      </div>
    </section>
    <template v-else-if="mode === 'edit'">
      <nav class="strip-nav">
        <button
          v-for="(p, i) in page.panels"
          :key="p.id"
          :aria-pressed="p.id === current.id"
          @click="select(p.id)"
        >
          第{{ i ? '二' : '一' }}格
        </button>
        <span class="state">{{ writing ? '保存中' : pending ? '待保存' : '已保存' }}</span>
        <button @click="change('whole')"><InkIcon name="rows" />整页</button>
        <button aria-label="画页操作" @click="change('more')"><InkIcon name="dots-three" /></button>
      </nav>
      <button class="art" :class="{ crop: focused.crop }" :disabled="loading" @click="images">
        <img
          v-if="focused.url"
          :src="focused.url"
          alt="本格选图"
          :style="{ 'object-position': focused.crop }"
        />
        <span v-else><InkIcon name="image" />选图</span>
      </button>
      <div class="paper-actions ink-hints">
        <button :disabled="loading" @click="album.click()">相册</button>
        <button :disabled="loading" @click="change('proof')">试画</button>
        <button v-if="focused.url" @click="framing">
          <InkIcon name="crop" />{{ focused.crop ? '调整取景' : '裁成横幅' }}
        </button>
        <button v-if="versions.length > 1 || (versions.length && !focused.url)" @click="change('pair')">
          候选 {{ versions.length }}
        </button>
        <span class="spacer" />
        <button @click="change('more')">{{ page.title }}</button>
      </div>
      <div v-if="reference" class="reference">
        <img :src="urls[reference.hash]" alt="参考图" /><span>仅作参考</span
        ><button @click="addPhoto(selectedPhoto(reference.refId))">用作画面</button>
      </div>
      <label class="ruled"
        ><span>{{ current.dialogue[0]?.speaker || '对白' }}</span
        ><textarea
          rows="2"
          v-model="line"
          aria-label="对白"
          placeholder="这一格，谁先开口？"
          maxlength="1000"
        />
      </label>
      <label v-for="(speech, i) in current.dialogue.slice(1)" :key="i" class="ruled"
        ><span>{{ speech.speaker || '对白' }}</span
        ><textarea
          rows="2"
          v-model="speech.text"
          :aria-label="'对白 ' + (i + 2)"
          @input="dirty()"
          maxlength="1000"
        />
      </label>
      <label class="ruled"
        ><span>旁白</span
        ><input
          v-model="current.caption"
          aria-label="旁白"
          @input="dirty()"
          placeholder="时间、地点或一句心声"
          maxlength="500"
      /></label>
      <label class="ruled"
        ><span>画面</span
        ><textarea
          rows="2"
          v-model="current.visual"
          aria-label="画面"
          @input="dirty()"
          placeholder="写下动作和构图"
          maxlength="2000"
        />
      </label>
      <button v-if="world.entries.length" class="item" @click="change('archive')">
        <InkIcon name="book-open" /><span>{{
          people.map((l) => l.name + refStatus(l)).join('、') || '关联档案'
        }}</span
        ><InkIcon name="caret-right" />
      </button>
      <small v-if="stale.includes(current.id)">原句有变动，画格已保留。请核对。</small>
      <p v-for="l in place" :key="l.refId" class="extract">
        <small>{{ l.name }}</small
        >{{ l.excerpt }}
      </p>
      <button v-if="origin && (!place.length || stale.includes(current.id))" @click="bindSource">
        关联当前原句
      </button>
    </template>
    <input ref="album" type="file" hidden accept="image/*" aria-label="选择画格图片" @change="selectPhoto" />
  </div>
</template>
<style scoped>
.comic-desk {
  font: 15px/1.55 var(--font-interface);
  padding-bottom: 16px;
  text-align: left;
}
.comic-desk button {
  min-height: 44px;
  gap: 6px;
}
.comic-desk svg {
  width: 19px;
  height: 19px;
  flex: none;
}
.paper-actions,
.item,
.reference,
.strip-nav {
  display: flex;
  align-items: center;
  gap: 14px;
}
.paper-actions {
  flex-wrap: wrap;
  gap: 8px 18px;
}
.item {
  width: 100%;
  border-bottom: 1px solid var(--hairline-soft);
  padding: 7px 0;
  justify-content: flex-start;
}
.item span,
.book {
  flex: 1;
  min-width: 0;
  text-align: left;
  overflow-wrap: anywhere;
}
.item .book {
  display: grid;
  gap: 1px;
  justify-content: stretch;
  font: 580 18px/1.6 var(--prose);
}
.comic-desk small,
.target,
.state,
.ink-hints {
  color: var(--text-secondary);
  font: 13px/1.6 var(--font-interface);
}
.comic-desk h3 {
  font: 650 16px/1.6 var(--font-interface);
  margin: 24px 0 4px;
}
.extract {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font: 17px/1.8 var(--prose);
  white-space: pre-line;
  margin: 10px 0 18px;
  overflow-wrap: anywhere;
}
.extract small {
  display: block;
}
.first-art img,
.art img,
.compare img {
  border-radius: 4px;
  display: block;
  width: 100%;
  max-height: 35vh;
  object-fit: contain;
}
.first-art {
  margin-bottom: 16px;
}
.strip-nav {
  gap: clamp(6px, 3vw, 18px);
  margin-bottom: 10px;
}
.strip-nav button {
  position: relative;
  white-space: nowrap;
  flex: none;
}
.strip-nav button:last-child {
  min-width: 32px;
}
.strip-nav [aria-pressed='true'] {
  font-weight: 650;
}
.strip-nav [aria-pressed='false'] {
  color: var(--text-secondary);
}
.strip-nav [aria-pressed='true']::after {
  position: absolute;
  bottom: 0;
  left: 20%;
  right: 20%;
  height: 2px;
  background: currentColor;
  content: '';
}
.state {
  margin-left: auto;
  white-space: nowrap;
}
.art {
  display: flex;
  width: 100%;
  min-height: 135px !important;
  padding: 0;
  border-radius: 4px;
  background: var(--surface-workbench-muted);
}
.art span {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--text-secondary);
}
.art.crop img {
  object-fit: cover;
  max-height: none;
  aspect-ratio: 2;
}
.ink-hints {
  gap: 11px;
  flex-wrap: nowrap;
}
.ink-hints button {
  font: inherit;
  white-space: nowrap;
  flex: none;
}
.ink-hints button:last-child {
  min-width: 0;
  flex: initial;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ruled {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid var(--hairline-soft);
}
.ruled span {
  font: 13px/1.6 var(--font-interface);
  color: var(--text-secondary);
  white-space: nowrap;
}
.comic-desk .ruled :is(input, textarea) {
  font: 17px/1.65 var(--prose);
  border: 0;
  background: transparent;
  padding: 0;
  min-height: 0;
  resize: none;
  flex: 1;
  min-width: 0;
}
.choose-art {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.choose-art button,
.choose-art img {
  width: 100%;
  border-radius: 3px;
  aspect-ratio: 1.6;
  object-fit: cover;
  padding: 0;
}
.compare {
  display: block;
  width: 100%;
  padding: 0 0 12px;
}
.compare span {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
}
.reference img {
  width: 70px;
  border-radius: 3px;
}
@media (max-width: 350px) {
  .strip-nav {
    gap: 7px;
  }
  .state {
    font-size: 12px;
  }
  .strip-nav svg {
    width: 17px;
  }
}
</style>
