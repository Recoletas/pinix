<script setup>
import { computed, ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Loading } from 'vant'
import {
  ChevronRight,
  Heart,
  Bookmark,
  MessageSquare,
  Copy,
  SquarePen,
  RotateCcw,
  Image as PictureIcon,
} from 'lucide-vue-next'
import {
  card,
  data,
  react,
  reacted,
  options,
  saveOptions,
  readLink,
  readChapter,
  finish,
  write,
  follow,
  following,
  notice,
  me,
  ui,
} from './state'
import { authorship, modes, kinds, readKey } from '../../community/content.mjs'
import { useReadingSample } from './useReadingSample'
import ChapterBranches from './ChapterBranches.vue'
import ReaderGallery from './ReaderGallery.vue'
import { circleLink } from '../../community/fandoms.mjs'
import Sheet from './Sheet.vue'
import Comments from './Comments.vue'
import Passage from './Passage.vue'
import { useReaderPictures } from './useReaderPictures'
import Plate from './Plate.vue'
import ReadingReferences from './ReadingReferences.vue'
import ReadingBar from './ReadingBar.vue'
import FandomNext from './FandomNext.vue'
const route = useRoute(),
  router = useRouter()
const { id, chapter } = route.params
const version = route.query.v
const row = ref(null),
  error = ref(''),
  anchor = ref(null),
  panel = ref(''),
  end = ref(null),
  gallery = ref(null)
const heading = ref(null)
const { sample, branches, askOpinion, rate, reachedEnd } = useReadingSample(row, panel, anchor)
const index = computed(() => row.value.chapters.findIndex((c) => c.id === row.value.chapter))
const next = computed(() => row.value.chapters[index.value + 1])
const isWorld = computed(() => row.value.world === row.value.id)
const category = computed(() => {
  const story = row.value
  if (story.kind !== 'world') return kinds[story.kind]
  if (story.chapters.length === 1 && story.fandoms?.length)
    return (story.complete ? '同人短篇' : '连载同人') + ' · ' + story.words.toLocaleString() + ' 字'
  return '第 ' + (index.value + 1) + ' 章'
})
const title = computed(() =>
  isWorld.value || row.value.chapters.length > 1 ? row.value.chapterTitle : row.value.title,
)
const historyCopy = computed(() => card(id)?.version !== row.value.version)
const commentCounts = computed(() => {
  const counts = {}
  for (const c of row.value.comments)
    if (c.paragraph != null && !c.folded) counts[c.paragraph] = (counts[c.paragraph] || 0) + 1
  return counts
})
const fragment = computed(() => row.value?.paragraphs[anchor.value])
const writingModes = computed(() =>
  Object.entries(modes).filter(
    ([key]) =>
      key !== 'viewpoint' ||
      row.value?.references?.objects.some((o) => o.kind === 'person') ||
      row.value?.cast?.length,
  ),
)
const anchorTitle = computed(
  () => ({ tools: '选中段落', choices: '从这里创作', text: '阅读设置', chapters: '目录' })[panel.value],
)
const refsPanel = ref()
const {
  once,
  showImages,
  required,
  pictures,
  plates,
  positions,
  register,
  loaded,
  savePosition,
  restorePosition,
  goToPicture,
  returnTo,
} = useReaderPictures(row, end, complete)
const pictureEvents = {
  open: (index) => gallery.value?.zoom(index),
  register,
  loaded,
  select: (id) => refsPanel.value?.show(id),
}
function inspectEntity(payload) {
  stop()
  refsPanel.value?.show(payload.id, payload)
}
const refreshImages = () => load(true, row.value.version)
const activePicture = ref(null)
function createAtImage(img, draw) {
  activePicture.value = img
  if (draw) fork('free', false, img.after ?? null, 'illustration')
  else open('choices', img.after ?? null)
}
function selectVersion(target) {
  panel.value = ''
  router.push(readLink(row.value, '', target === card(id)?.version ? '' : target))
}
let previousTop = 0,
  timer,
  startY
const cancel = new AbortController()
function start(e, i) {
  if (e.button !== 0) return
  stop()
  startY = e.clientY
  timer = setTimeout(() => open('tools', i), 480)
}
function stop() {
  clearTimeout(timer)
}
function open(name, i = null) {
  stop()
  if (panel.value || gallery.value?.preview || ui.panel) return
  previousTop = window.scrollY
  anchor.value = i
  if (i != null) positions.get(i)?.focus({ preventScroll: true })
  panel.value = name
}
function showPassage() {
  if (anchor.value == null || !panel.value) return
  const el = positions.get(anchor.value)
  const top = el.getBoundingClientRect().top + window.scrollY
  const gap = Math.max(60, (innerHeight * 0.38 - el.clientHeight) * 0.5)
  window.scrollTo({
    top: top - gap,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
watch(panel, async (name) => {
  if (!name) activePicture.value = null
  if (name) {
    await nextTick()
    showPassage()
  } else if (anchor.value !== null) {
    window.scrollTo({ top: previousTop, behavior: 'instant' })
    positions.get(anchor.value)?.focus({ preventScroll: true })
    anchor.value = null
  }
})
async function copy() {
  try {
    await navigator.clipboard.writeText(
      fragment.value + '\n——' + row.value.author + '《' + row.value.title + '》',
    )
    notice('已复制摘录与署名')
    panel.value = ''
  } catch {
    notice('请允许使用剪贴板')
  }
}
function fork(mode, remix = false, at = anchor.value, kind = 'side_story', extra = {}) {
  const item = row.value
  const image = activePicture.value
  const paragraph = image
    ? (image.after ?? null)
    : (at ?? (item.paragraphs.length ? item.paragraphs.length - 1 : null))
  const nearPic = image || pictures.value.find((p) => p.reference && p.after === paragraph)
  activePicture.value = null
  write({
    world: item.world,
    fandoms: item.fandoms,
    mode,
    kind,
    from: {
      id: item.id,
      version: item.version,
      chapter: item.chapter,
      paragraph,
      quote: item.paragraphs[paragraph] || '',
      ...(image && { placement: image.placement }),
    },
    ...(kind === 'illustration'
      ? {
          intent: 'draw',
          referencePlacement: nearPic?.placement || '',
          scenePrompt: image?.caption || '',
          related: nearPic?.links || [],
        }
      : {}),
    ...(remix ? { premise: item.diff?.join('\n'), characters: item.characters, style: item.style } : {}),
    ...extra,
  })
}
function tryStyle() {
  const { world, id, version, style } = row.value
  write({ world, style, kind: 'side_story', from: { id, version, paragraph: null, chapter: '' } })
}
function parentLink(p) {
  const plot=row.value.plot
  const origin=history.state?.storySource
  const source=plot && origin?.id===p.id && origin.chapter===plot.chapter ? origin :
    {chapter:plot?.chapter||p.chapter,version:p.version,paragraph:plot?.paragraph??p.paragraph}
  const target = readLink(p, source.chapter, source.version)
  if (source.paragraph != null) target.query.p = source.paragraph
  if (p.placement) target.query.picture = p.placement
  return target
}
async function showPageImages() {
  once.value = true
  await nextTick()
  goToPicture(route.query.picture)
}
function jump() {
  const idx = route.query.p
  restorePosition(idx, route.query.picture)
  if (route.query.discuss) open('comments', idx == null ? null : Number(idx))
}
watch(
  [() => route.query.p, () => route.query.discuss, () => route.query.picture, () => route.query.comment],
  ([paragraph, discuss, picture]) => {
    if (row.value && (paragraph != null || discuss || picture)) jump()
  },
  { flush: 'post' },
)
async function complete() {
  if (document.hidden || cancel.signal.aborted) return
  try {
    const current = row.value
    const key = readKey(current, current.chapter)
    const first = !data.value.progress[key]
    await finish(current, sample())
    if (first && !cancel.signal.aborted && !ui.problem) await load(true, current.version)
    if (!cancel.signal.aborted) reachedEnd()
    return true
  } catch (e) {
    notice(e.message)
  }
}
function visibility() {
  if (document.hidden) savePosition(true)
}
function onPageHide() {
  savePosition(true)
}
let request = 0
async function load(reload = false, edition = version) {
  const run = ++request
  error.value = ''
  try {
    const result = await readChapter(id, chapter, edition, cancel.signal)
    if (run !== request || cancel.signal.aborted) return
    row.value = result
    if (reload) return true
    await nextTick()
    requestAnimationFrame(jump)
  } catch (e) {
    if (!cancel.signal.aborted && run === request) {
      if (reload) notice(e.message)
      else error.value = e.message
    }
  }
}
watch(
  () => me.value?.id,
  () => {
    if (row.value) void load(true, row.value.version)
  },
)
watch(
  () => card(id),
  (item, previous) => {
    if (previous && !item && !ui.problem && row.value) {
      panel.value = ''
      router.replace('/')
    }
  },
)
function navigate(ch) {
  panel.value = ''
  router.push(readLink(row.value, ch.id, historyCopy.value ? row.value.version : ''))
}
onMounted(() => {
  void load()
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', onPageHide)
})
onBeforeUnmount(() => {
  savePosition(true)
  stop()
  cancel.abort()
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('pagehide', onPageHide)
})
</script>
<template>
  <ReadingBar :row="row" :heading="heading" :title="row && title" @open="open" />
  <div v-if="error" class="empty">
    <p>{{ error }}</p>
    <button class="subtle" @click="load()">重试</button>
  </div>
  <div v-else-if="!row" class="empty"><Loading /></div>
  <main v-else class="game-page reader">
    <section class="section heading">
      <div v-if="historyCopy" class="quiet">
        历史版本 · <router-link class="link" :to="readLink(row)">阅读新版</router-link>
      </div>
      <h1 ref="heading">{{ title }}</h1>
      <div class="meta">
        <router-link :to="'/profile/' + row.authorId">{{ row.author }}</router-link>
        <span>·</span><span>{{ category }}</span
        ><span v-if="row.sample">试读</span>
        <span class="by-ai" v-if="row.ai !== 'human'">{{ authorship[row.ai] }}</span>
      </div>
      <div v-if="row.fandoms?.length > 1" class="meta circles">
        <router-link class="link" v-for="n in row.fandoms" :key="n" :to="circleLink(n)"
          >{{ n }} ›</router-link
        >
      </div>
      <router-link v-if="row.parent && !row.recommend" class="source" :to="parentLink(row.parent)"
        >{{ row.plot || row.parent.chapter ? '接自' : '取材自' }}《{{
          row.attribution?.at(-1)?.title || card(row.parent.id)?.title || row.worldTitle
        }}》{{ row.parent.placement ? '插画' : '' }} ›</router-link
      >
    </section>
    <div
      v-if="!showImages && (required || route.query.picture) && pictures.length"
      class="section stack hidden-art"
    >
      <p v-for="pic in pictures.filter((p) => p.caption)" :key="pic.placement">{{ pic.caption }}</p>
      <button class="subtle" @click="showPageImages"><PictureIcon />仅查看本页图片</button>
    </div>
    <div v-if="showImages && pictures.length" class="lead-art" :class="{ comic: row.kind === 'comic' }">
      <Plate
        :items="plates.get(-1)"
        :title="title"
        :objects="row.references?.objects"
        :refresh="refreshImages"
        v-on="pictureEvents"
      />
      <ReaderGallery
        ref="gallery"
        :row="row"
        :pictures="pictures"
        @create="createAtImage"
        @return="returnTo"
      />
    </div>
    <article
      class="prose-reading-plane"
      :style="{
        '--experience-prose-size': options.font + 'px',
        '--experience-leading': options.leading,
        '--archive-ink': 'var(--text-primary)',
      }"
    >
      <template v-for="(text, i) in row.paragraphs" :key="i">
        <p
          :ref="(el) => (el ? positions.set(i, el) : positions.delete(i))"
          class="prose"
          :class="{ marked: anchor === i, recalled:route.query.p===String(i)&&!route.query.discuss }"
          tabindex="0"
          @pointerdown="start($event, i)"
          @pointermove="Math.abs($event.clientY - startY) > 9 && stop()"
          @pointercancel="stop"
          @pointerup="stop"
          @contextmenu.prevent="open('tools', i)"
          @keydown.enter.self="open('tools', i)"
        >
          <Passage
            :text="text"
            :entities="row.references?.objects"
            :paragraph="i"
            @inspect="inspectEntity"
          /><button
            v-if="options.bubbles && commentCounts[i]"
            class="bubble"
            :class="{ lit: commentCounts[i] >= 10 }"
            :aria-label="commentCounts[i] + ' 条段评'"
            @pointerdown.stop
            @click.stop="open('comments', i)"
          >
            {{ commentCounts[i] }}
          </button>
        </p>
        <Plate
          v-if="showImages && plates.has(i)"
          :items="plates.get(i)"
          :title="title"
          :objects="row.references?.objects"
          :refresh="refreshImages"
          v-on="pictureEvents"
        />
      </template>
    </article>
    <p v-if="row.credit" class="section source">{{ row.credit }}</p>
    <div ref="end" class="end"></div>
    <div v-if="askOpinion" class="section row">
      <small>这篇符合你的关注吗？</small>
      <button class="link" @click="rate(true)">符合</button>
      <button class="quiet" @click="rate(false)">不符合</button>
    </div>
    <ChapterBranches v-if="!next" ref="branches" :row="row" />
    <section class="section links">
      <router-link v-if="row.plot&&row.parent" :to="parentLink(row.parent)" class="row next">回到{{ row.parent.placement?'插图':'原句' }} <ChevronRight/></router-link>
      <router-link
        v-if="row.recommend && card(row.recommend)"
        class="listing row"
        :to="parentLink(row.parent)"
        >{{ row.attribution?.at(-1)?.title || card(row.recommend).title }}<ChevronRight
      /></router-link>
      <ReadingReferences ref="refsPanel" :row="row" @jump="returnTo" @picture="goToPicture" />
      <div v-if="row.tags.length" class="references">
        <button
          v-for="tag in row.tags"
          :key="tag"
          :aria-pressed="following('tag', tag)"
          @click="follow('tag', tag)"
        >
          # {{ tag }}{{ following('tag', tag) ? ' ✓' : ' +' }}
        </button>
      </div>
      <div class="row participation">
        <button :aria-pressed="reacted('like', id)" @click="react('like', id)">
          <Heart />{{ card(id)?.likes || '喜欢' }}
        </button>
        <button @click="open('comments')">
          <MessageSquare />{{ row.comments.filter((c) => c.paragraph == null && !c.folded).length || '讨论' }}
        </button>
        <button :aria-pressed="reacted('save', id)" @click="react('save', id)">
          <Bookmark />{{ reacted('save', id) ? '已收藏' : '收藏' }}
        </button>
        <button v-if="row.policy.fork" @click="open('choices')">
          <SquarePen />{{ row.kind === 'prompt' ? '接写' : '二创' }}
        </button>
      </div>
      <button v-if="next" class="row next" @click="navigate(next)">
        <span
          >下一章&emsp;{{
            historyCopy ? next.title : card(id)?.chapters[index + 1]?.title || next.title
          }}</span
        ><ChevronRight />
      </button>
      <router-link
        v-if="
          isWorld && !next && (!row.fandoms?.length || row.references?.objects?.length || row.references?.map)
        "
        class="row next"
        :to="'/world/' + id + '?tab=档案'"
        >走进《{{ row.title }}》<ChevronRight
      /></router-link>
      <details v-if="!isWorld && (row.diff?.length || row.style || row.attribution?.length)" class="recipe">
        <summary>这篇作品的创作配方</summary>
        <p>{{ modes[row.mode] }}</p>
        <p v-for="(line, i) in row.diff" :key="i">{{ line }}</p>
        <template v-if="row.style"
          ><p>文风&emsp;{{ row.style }}</p>
          <button v-if="row.policy.fork" class="link" @click="tryStyle">试用这个文风</button></template
        >
        <router-link
          v-for="u in row.attribution"
          :key="u.version"
          :to="readLink(u, '', u.version)"
          class="source"
          >{{ u.author }}《{{ u.title }}》</router-link
        >
        <button class="subtle" v-if="row.policy.fork" @click="fork(row.mode || 'free', true)">
          <RotateCcw />沿用前提，换一个结局
        </button>
      </details>
    </section>
    <ChapterBranches v-if="next" ref="branches" :row="row" />
    <FandomNext v-if="!next && row.fandoms?.length && !row.plot" :row="row" />
    <Sheet :title="anchorTitle" :show="Boolean(anchorTitle)" @close="panel = ''">
      <section v-if="panel === 'text'" class="stack" @change="saveOptions">
        <label class="row"
          >字号&emsp;{{ options.font }}<input v-model.number="options.font" type="range" min="15" max="28"
        /></label>
        <label class="row"
          >行距&emsp;{{ options.leading
          }}<input v-model.number="options.leading" type="range" min="1.4" max="2.4" step=".05"
        /></label>
        <label class="row">段末气泡<input type="checkbox" v-model="options.bubbles" /></label>
        <label class="row">纯文字<input type="checkbox" v-model="options.pure" /></label>
        <select aria-label="外观" v-model="options.theme">
          <option value="auto">跟随系统</option>
          <option value="light">浅色</option>
          <option value="dark">深色</option>
        </select>
      </section>
      <div class="actions" v-else-if="panel === 'tools'">
        <button @click="panel = 'comments'"><MessageSquare />写段评</button>
        <button @click="copy"><Copy />摘录</button>
        <button v-if="row.policy.fork" @click="panel = 'choices'"><SquarePen />从这里创作</button>
      </div>
      <div v-else-if="panel === 'choices'" class="actions">
        <button v-for="[key, label] in writingModes" :key="key" @click="fork(key)">{{ label }}</button>
        <button @click="fork('free', false, anchor, 'illustration')">为这里画一幅画</button>
      </div>
      <div v-else class="actions">
        <template v-if="row.versions.length > 1">
          <small>发布记录</small>
          <button
            v-for="(v, i) in row.versions"
            :key="v.version"
            :aria-pressed="v.version === row.version"
            @click="selectVersion(v.version)"
          >
            第 {{ row.versions.length - i }} 版&emsp;{{ new Date(v.date).toLocaleDateString()
            }}{{ i ? '' : ' · 最新' }}
          </button>
          <small>本版目录</small>
        </template>
        <button
          v-for="(ch, i) in row.chapters"
          :key="ch.id"
          :aria-pressed="ch.id === row.chapter"
          @click="navigate(ch)"
        >
          {{ i + 1 }}&emsp;{{ ch.title || '未读章节' }}
        </button>
      </div>
    </Sheet>
    <Comments
      :row="row"
      :paragraph="anchor"
      :focus-comment="typeof route.query.comment === 'string' ? route.query.comment : ''"
      :show="panel === 'comments'"
      @close="panel = ''"
      @reload="load(true)"
    />
  </main>
</template>
<style scoped>
.hidden-art {
  font-size: 14px;
  color: var(--text-secondary);
}
.hidden-art button {
  align-self: flex-start;
}
.heading {
  margin: 6px 0 12px;
}
.heading h1 {
  font: 650 26px/1.5 var(--font-display);
  margin-bottom: 10px;
}
.heading .meta {
  font-size: 13px;
}
.reader .prose-reading-plane {
  padding-inline: var(--gutter);
  text-spacing-trim: trim-start;
  text-autospace: no-autospace;
  --experience-block-gap: 0.82em;
  line-break: strict;
  word-break: normal;
}
.reader .prose-reading-plane p.prose {
  font-size: inherit !important;
  text-indent: 2em;
  touch-action: pan-y pinch-zoom;
  -webkit-touch-callout: none;
  user-select: none;
  white-space: pre-wrap;
  line-height: inherit;
  position: relative;
  letter-spacing: 0.015em;
  text-align: justify;
  text-wrap: pretty;
  scroll-margin-block-start: 0.65em;
  overflow-wrap: break-word;
  outline: none;
}
/* Keep the reading position and Enter shortcut, with focus outside the text measure. */
.reader .prose:focus-visible:not(.marked)::before {
  content: '';
  position: absolute;
  inset-inline-start: calc(var(--gutter) * -0.55);
  top: calc((1lh - 1.1em) / 2);
  height: 1.1em;
  border-inline-start: 2px solid var(--text-muted);
  border-radius: 1px;
}
.reader .prose-reading-plane .prose.marked {
  background: var(--accent-light);
  border-radius: 3px;
  outline: none;
}
.reader p.recalled {box-shadow: -3px 0 var(--accent);animation:recall 2.8s ease-in-out both}
@keyframes recall {
  0%, 46% { background:var(--accent-light) }
  to { background:transparent;box-shadow:-3px 0 transparent }
}
@media (prefers-reduced-motion:reduce){.reader p.recalled{animation:none;box-shadow:-3px 0 var(--accent)}}
.reader .prose .bubble {
  display: inline-flex;
  position: relative;
  font: 12px/1.2 var(--font-interface);
  vertical-align: middle;
  text-indent: 0;
  color: var(--text-muted);
  border: 1px solid var(--border);
  border-radius: 8px;
  min-height: 18px;
  min-width: 22px;
  padding: 0 5px;
  margin-left: 0.4em;
}
.bubble:before {
  position: absolute;
  content: '';
  inset: -11px -8px;
}
.reader .prose .lit {
  color: var(--accent);
  border-color: currentColor;
}
.source,
.references {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 2;
  color: var(--text-secondary);
}
.source {
  margin-top: 8px;
}
.end {
  height: 1px;
}
.participation {
  margin: 10px 0;
  color: var(--text-secondary);
  font-size: 14px;
}
.participation svg {
  width: 18px;
}
.reader .next {
  width: 100%;
  min-height: 60px;
  color: var(--text-primary);
  font: 550 16px/1.65 var(--font-interface);
  border-block: 1px solid var(--hairline-soft);
  text-align: left;
}
.recipe {
  padding-top: 16px;
  font-size: 14px;
  color: var(--text-secondary);
}
.recipe summary {
  cursor: pointer;
  line-height: 42px;
}
.recipe p {
  margin: 8px 0;
}
.recipe .subtle {
  margin-top: 12px;
}
</style>
