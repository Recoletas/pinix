<script setup>
import { computed, nextTick, ref, shallowRef, watch, defineAsyncComponent } from 'vue'
import { atParagraph, layoutOf, positioned, withPlacement } from '../../../services/writing/chapterPictures'
import Pictures from '../editor/Pictures.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import Passage from '../../reading/public/Passage.vue'

const SceneSketch = defineAsyncComponent(() => import('./SceneSketch.vue'))
const ComicDesk = defineAsyncComponent(() => import('./ComicDesk.vue'))
const comic=ref(),fromArt=shallowRef()
function drawPage(photo) {
  fromArt.value=photo
  tab.value='comic'
}
const props = defineProps({
  chapter: Object,
  selection: Object,
  apply: Function,
  matches: Function,
  applyTrial: Function,
  jump: Function,
  standalone: Boolean,
  fromChat: Boolean,
  initial: Object,
})
const emit = defineEmits(['return', 'discuss'])
const chapterPage = props.chapter.kind === 'chapter'
const sketch = shallowRef()
function startSketch(kind, item, instruction) {
  sketch.value = {
    kind,
    instruction,
    photo: item?.photo,
    selection: item ? layout.value.ranges[item.index] : props.selection,
    origin: tab.value,
  }
  tab.value = 'sketch'
}
function finishSketch(next) {
  previous.value = null
  tab.value = next
}
const tab = ref(''),
  focus = ref(null),
  gallery = ref(),
  busy = ref(false),
  error = ref('')
if (props.initial) {
  startSketch(props.initial.kind, null, props.initial.instruction)
  sketch.value = { ...sketch.value, ...props.initial }
}
const panel = ref(),
  previous = shallowRef(),
  draft = ref(),
  entries = shallowRef([]),
  search = ref('')
const layout = computed(() => layoutOf(props.chapter.value, props.selection))
const photos = computed(() => props.chapter.photos)
const all = computed(() => positioned(layout.value, photos.value))
const pages = computed(() => {
  const result = layout.value.lines.map((line, index) => ({ index, line, images: [] }))
  for (const p of all.value) if (p.index >= 0) result[p.index].images.push(p)
  return result
})
const active = computed(() => all.value.find((p) => p.image.placement === focus.value))
const recent = computed(() => photos.value.find((p) => p.id === previous.value?.id))
const atCaret = (photo) =>
  layout.value.selected >= 0 &&
  all.value.find((p) => p.index === layout.value.selected && p.photo.id === photo.id)
const unresolved = (photo) => all.value.find((p) => p.index < 0 && p.photo.id === photo.id)
const current = computed(() => layout.value.lines[layout.value.selected])
const title = computed(
  () =>
    ({ read: '图文预览', edit: '编辑配图', move: '选择新的位置', sketch: '图文助手', comic: comic.value?.title||'漫画' })[tab.value] ||
    '参考图与配图',
)
const back = computed(() =>
  tab.value==='comic' ? comic.value?.back : props.fromChat && (!tab.value || (tab.value === 'sketch' && !sketch.value.origin))
    ? () => emit('return')
    : tab.value && !props.standalone
      ? () => {
          tab.value = tab.value === 'sketch' ? sketch.value.origin : ''
        }
      : undefined,
)
defineExpose({ title, back, flush:()=>comic.value?.flush()??true, stretch: computed(() => ['sketch','comic'].includes(tab.value)) })
watch(tab, async () => {
  search.value = ''
  await nextTick()
  const el = panel.value
  if (el) el.closest('.scroll').scrollTop = 0
})
function zoom(photo) {
  gallery.value.showPhoto(photos.value.findIndex((p) => p.id === photo.id))
}
function url(photo) {
  return gallery.value?.urls[photo.hash]
}
async function save(photo, items, undo = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (!(await props.apply((list) => ({ photos: withPlacement(list, photo, items) }))))
      throw Error('未能保存配图。请先回到正文核对。')
    previous.value = undo ? null : { id: photo.id, items: photo.placements || [] }
    tab.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function insert(photo) {
  const image = atParagraph(layout.value, layout.value.selected)
  return save(photo, [...(photo.placements || []), image])
}
async function open(p, mode) {
  focus.value = p.image.placement
  draft.value = { caption: p.image.caption, links: [...p.image.links] }
  tab.value = mode
  error.value = ''
  if (mode !== 'edit') return
  try {
    const { openWorld } = await import('../../../services/writing/manuscriptWorld')
    const world = await openWorld(props.chapter, props.selection)
    entries.value = world.entries.filter((e) => e.type === 'character' || e.type === 'location')
  } catch (e) {
    error.value = e.message
  }
}
function revise(p, image) {
  return save(
    p.photo,
    p.photo.placements.flatMap((pic) =>
      pic.placement === p.image.placement ? (image ? [image] : []) : [pic],
    ),
  )
}
function move(index) {
  return revise(active.value, atParagraph(layout.value, index, active.value.image))
}
function confirm() {
  return revise(active.value, {
    ...active.value.image,
    caption: draft.value.caption.trim(),
    links: [...draft.value.links],
  })
}
const cards = computed(() => {
  const keys = new Map(entries.value.map((e) => [e.id, e.name]))
  for (const id of draft.value?.links || []) if (!keys.has(id)) keys.set(id, '已移除的档案')
  return [...keys].filter(([, name]) => name.includes(search.value))
})
</script>
<template>
  <section ref="panel" class="layouts">
    <p v-if="error" role="alert">{{ error }}</p>
    <section v-show="!tab">
      <div class="scene-actions">
        <button aria-label="画这一场" :disabled="busy" @click="startSketch('draw')"><InkIcon name="image-square"/>试画</button>
        <button aria-label="看图试写" :disabled="busy" @click="startSketch('write')"><InkIcon name="pencil-line"/>试写</button>
        <button aria-label="对照原文" v-if="current" :disabled="busy" @click="startSketch('compare')"><InkIcon name="book-open"/>对照</button>
        <button v-if="chapterPage" @click="drawPage()"><InkIcon name="rows"/>漫画</button>
      </div>
      <div class="row sketch-row" v-if="all.length || recent">
        <button v-if="all.length" class="quiet" @click="tab = 'read'"><InkIcon name="book-open" /> 预览本章</button>
        <span class="spacer" />
        <button class="quiet" v-if="recent" :disabled="busy" @click="save(recent, previous.items, true)">
          <InkIcon name="arrow-u-up-left" />撤销排版
        </button>
      </div>
      <p
        class="quote"
        v-if="chapterPage && current && (!photos.length || photos.some((photo) => !atCaret(photo)))"
      >
        {{ current }}
      </p>
      <small v-if="chapterPage && !current">把光标放到正文段落里，即可在段后配图。</small>
      <Pictures ref="gallery" :photos="photos" :apply="apply">
        <template #default="{ photo, busy: picking, url: src }">
          <button v-if="unresolved(photo)" class="link put" @click="open(unresolved(photo), 'move')">
            核对原句 <InkIcon name="caret-right" :size="16" />
          </button>
          <button
            v-else-if="chapterPage && current && !atCaret(photo)"
            class="link put"
            :disabled="busy || picking || !src"
            @click="insert(photo)"
          >
            <InkIcon name="download-simple" />放到这段后
          </button>
          <button v-else-if="atCaret(photo)" class="link put" @click="open(atCaret(photo), 'edit')">
            编辑配图 <InkIcon name="caret-right" :size="16" />
          </button>
          <small v-else class="spacer">{{ photo.width }} × {{ photo.height }}</small>
        </template>
        <template #layout="{ photo }">
          <button class="link put" v-if="chapterPage" @click="drawPage(photo)"><InkIcon name="rows"/>画成漫画</button>
          <div
            class="layout-row"
            v-for="p in all.filter((item) => item.photo.id === photo.id)"
            :key="p.image.placement"
          >
            <button class="edit" @click="open(p, 'edit')">
              <small v-if="p.index < 0" class="lost">待定位 · 原句已改或有重复</small>
              <small v-else
                ><span>第 {{ p.index + 1 }} 段后</span> · {{ p.image.caption ? '编辑' : '添加图注' }}</small
              >
              <span>{{ p.image.caption || p.image.anchor.quote }}</span>
            </button>
            <button class="quiet" @click="open(p, 'move')">
              <InkIcon name="arrows-left-right" /> {{ p.index < 0 ? '定位' : '移动' }}
            </button>
          </div>
        </template>
      </Pictures>
    </section>
    <ComicDesk v-if="tab==='comic'" ref="comic" :book-id="chapter.bookId" :chapter="chapter" :range="layout.ranges[layout.selected]" :photo="fromArt" :apply="apply" :jump="jump" @exit="tab=''"/>
    <SceneSketch
      v-if="tab === 'sketch'"
      :initial="sketch"
      :thumbnails="gallery?.urls || {}"
      :standalone="standalone"
      :chapter="chapter"
      :matches="matches"
      :apply="apply"
      :apply-trial="applyTrial"
      @done="finishSketch"
      @discuss="emit('discuss', $event)"
    />
    <template v-else-if="tab === 'read'">
      <small v-if="all.some((p) => p.index < 0)" class="lost">待定位的插图暂不排入正文</small>
      <article>
        <h2>{{ chapter.value.title }}</h2>
        <template v-for="part in pages" :key="part.index">
          <p><Passage :text="part.line" /></p>
          <figure v-for="p in part.images" :key="p.image.placement">
            <button v-if="url(p.photo)" @click="zoom(p.photo)" aria-label="查看原图">
              <img :src="url(p.photo)" alt="" />
            </button>
            <small class="lost" v-else>原图尚未载入</small>
            <figcaption v-if="p.image.caption">{{ p.image.caption }}</figcaption>
            <div class="plate-tools">
              <button @click="startSketch('compare', p)">对照原文</button>
              <button @click="startSketch('write', p)">看图试写</button>
            </div>
          </figure>
        </template>
      </article>
    </template>
    <template v-else-if="tab === 'edit' && active">
      <div class="stack">
        <img class="still" v-if="url(active.photo)" :src="url(active.photo)" alt="当前插图" />
        <p class="quote">{{ active.image.anchor.quote }}</p>
        <input v-model="draft.caption" placeholder="添加图注" maxlength="300" aria-label="插图图注" />
        <details v-if="entries.length || draft.links.length">
          <summary>
            关联人物与地点 <small>{{ draft.links.length || '' }}</small>
          </summary>
          <input v-if="entries.length > 6" type="search" placeholder="找人物或地点" v-model.trim="search" />
          <label v-for="[id, name] of cards" :key="id" class="row">
            <input
              type="checkbox"
              v-model="draft.links"
              :value="id"
              :disabled="!draft.links.includes(id) && draft.links.length >= 8"
            />{{ name }}
          </label>
        </details>
        <button class="action" :disabled="busy" @click="confirm">保存配图</button>
        <button class="quiet" :disabled="busy" @click="revise(active, null)">撤下配图，保留原图</button>
      </div>
    </template>
    <template v-else-if="tab === 'move' && active">
      <small>原位置</small>
      <p class="quote">{{ active.image.anchor.quote }}</p>
      <button class="link" v-if="current && active.index !== layout.selected" @click="move(layout.selected)">
        移到光标所在段后
      </button>
      <p v-if="!pages.length" class="empty">写好正文后再来定位</p>
      <input v-if="pages.length > 6" type="search" placeholder="查找正文" v-model.trim="search" />
      <button
        class="target"
        v-for="part in pages.filter((line) => line.line.includes(search))"
        :key="part.index"
        @click="move(part.index)"
        :disabled="busy || part.index === active.index"
      >
        <small>{{ part.index + 1 }}<span v-if="part.index === active.proposal"> · 改后</span></small>
        <span>{{ part.line }}</span>
        <InkIcon name="caret-right" :size="16" />
      </button>
    </template>
  </section>
</template>
<style scoped>
.sketch-row {
  flex-wrap: wrap;
  column-gap: 5px;
}
.sketch-row button {
  padding-inline: 3px;
  font-size: 14px;
}
.plate-tools {
  display: flex;
  justify-content: center;
  gap: 24px;
  margin-top: 5px;
}
.plate-tools button {
  width: auto;
  color: var(--text-secondary);
  font: 14px/1.5 var(--font-body);
}
.scene-actions {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--hairline-soft);
  margin-bottom: 12px;
}
.scene-actions button {
  min-width: 56px;
  min-height: 48px;
  font-size: 14px;
  gap: 4px;
  padding: 0 2px;
}
.scene-actions svg {
  width: 19px;
}
.quote {
  font: 16px/1.7 var(--font-body);
  border-left: 2px solid var(--hairline);
  margin: 10px 0 16px;
  padding-left: 12px;
  text-wrap: pretty;
}
.quote,
.edit > span,
.target > span {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.layout-row,
.target {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 12px;
  padding: 0 0 10px;
}
.target {
  padding-top: 10px;
  border-bottom: 1px solid var(--hairline-soft);
}
.edit,
.target span {
  min-width: 0;
  flex: 1;
  text-align: left;
}
.edit {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: stretch;
  padding: 4px 0;
}
.target {
  line-height: 1.75;
  min-height: 52px;
}
.lost {
  color: var(--accent);
}
.put {
  font-size: 14px;
  padding-inline: 3px;
  flex: 1;
}
.still {
  width: 100%;
  height: 19dvh;
  object-fit: contain;
}
article {
  overflow-wrap: anywhere;
  font: var(--writing-size, 18px)/1.9 var(--font-body);
  padding: 14px 0 32px;
}
article p {
  margin-top: 0.94em;
  text-indent: 2em;
  white-space: pre-wrap;
  line-break: strict;
  text-wrap: pretty;
}
article figure {
  margin: 16px 0;
  text-align: center;
}
article button,
article img {
  display: block;
  width: 100%;
  padding: 0;
}
article img {
  max-height: 40dvh;
  object-fit: contain;
  border-radius: 7px;
}
figcaption {
  color: var(--text-secondary);
  margin-top: 7px;
  font: 14px/1.65 var(--font-body);
}
</style>
