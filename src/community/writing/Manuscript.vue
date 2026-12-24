<script setup>
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue'
import { keyboardVisible } from '../../platform/lifecycle/mobileLifecycle'
import { isNativePlatform } from '../../platform/runtime'
import { useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import InkIcon from '../InkIcon.vue'
import ReadingType from '../ReadingType.vue'
import { useChapterArt } from './useChapterArt'
import { keyFor, library } from '../../services/writing/privateLibrary'
import { notice, options, saveOptions } from '../state'
import { chapterLabel, locationFor, nextChapterTitle } from './locations'
import { useManuscriptDock } from './useManuscriptDock'
import ProposedText from './ProposedText.vue'
import { useManuscript } from './useManuscript'
import { trialEdit } from '../trialText'
import Sheet from '../Sheet.vue'
import { showInArchive } from '../worldChoice'
const CollectNote = defineAsyncComponent(() => import('./CollectNote.vue'))
import { usePageViewport, useAssistantBack } from '../usePageViewport'
import './writing.css'

useAssistantBack(() => (!fromArchive && !fromAssistant) || !!panel.value || open.value)
const router = useRouter()
const ReadingOrigin = defineAsyncComponent(() => import('../reading/ReadingOrigin.vue'))
const FindPassage = defineAsyncComponent(() => import('./FindPassage.vue'))
const ChapterNotes = defineAsyncComponent(() => import('./ChapterNotes.vue'))
const WorldLookup = defineAsyncComponent(() => import('./WorldLookup.vue'))
const ManuscriptDock = defineAsyncComponent(() => import('./ManuscriptDock.vue'))
const CreativeTools = defineAsyncComponent(() => import('./CreativeTools.vue'))
const tool = ref(null)
const selection = shallowRef(null)
const {
  isNote,
  bookId,
  chapterId,
  entry,
  title,
  text,
  count,
  photos,
  error,
  composing,
  state,
  input,
  saving,
  edit,
  canUndo,
  canRedo,
  historyCommand,
  historyKey,
  replaceText,
  beforeEdit,
  compositionStart,
  compositionEnd,
  queue,
  updatePhotos,
  rename,
  insertNote,
  setScene,
  selectSource,
  flush,
  copyText,
  keepCopy,
  conflict,
} = useManuscript()
const panel = ref(''),
  draftTitle = ref(''),
  loading = ref(false),
  problem = ref('')
const heads = shallowRef([]),
  viewport = usePageViewport(),
  resumeTyping = ref(false)
const {
  dock,
  target,
  open,
  moved,
  selected,
  changed,
  track,
  start,
  showDock,
  dismiss,
  locate,
  reveal,
  matchesDock,
  apply,
} = useManuscriptDock({ input, entry, text, composing, conflict, loading, flush, selectSource, applyTrial })
const book = computed(() => heads.value.find((h) => h.kind === 'book' && h.id === bookId))
const chapters = computed(() => {
  const byId = new Map(
    heads.value.filter((h) => h.kind === 'chapter' && h.bookId === bookId).map((h) => [h.id, h]),
  )
  return book.value?.chapterIds.map((id) => byId.get(id)).filter(Boolean) || []
})
const volume = shallowRef()
const heading = computed(() =>
  chapterLabel(title.value, (volume.value?.chapterIds.indexOf(chapterId) ?? -1) + 1),
)
const { images: art } = useChapterArt(computed(() => (isNote ? null : entry.value)))
const opener = ref()
const pictured = ref(false)
watch(() => art.value[0], () => { pictured.value = false })
function artLoaded(event) {
  // A photo arriving after the writer has started cannot move the active line.
  if (event.target.src === art.value[0] && !focused.value && !input.value.scrollTop) pictured.value = true
}
const pastHeading = ref(false)
let headingHeight = 0
function positionHeading() {
  if (!opener.value) return
  const offset = Math.min(input.value.scrollTop, headingHeight)
  pastHeading.value = offset >= headingHeight
  opener.value.style.transform = 'translateY(' + -offset + 'px)'
}
// The keyboard or assistant can hide the opener without a scroll event.
watch(opener, (el, _, cleanup) => {
  if (!el) return
  function measure() {
    headingHeight = el.offsetHeight
    el.parentElement.style.setProperty('--heading-size', headingHeight + 'px')
    positionHeading()
  }
  measure()
  const observer = new ResizeObserver(measure)
  // Artwork and keyboard height can change only the opener's padding.
  observer.observe(el, { box: 'border-box' })
  cleanup(() => observer.disconnect())
}, { flush: 'post' })
function onScroll() {
  positionHeading()
  queue(false)
}
const panelTitle = computed(
  () =>
    ({
      chapters: book.value?.title || '章节',
      find: '查找正文',
      type: '正文排版',
      rename: '修改章名',
      new: '新建章节',
      notes: tool.value?.title || '速记',
      collect: tool.value?.title || '收为设定',
      more: isNote ? '速记' : '本章',
      pictures: tool.value?.title || '私密参考图',
      world: tool.value?.title || '本书设定',
    })[panel.value],
)
const pageStyle = computed(() => ({
  '--writing-size': options.font + 'px',
  '--writing-leading': options.leading,
  ...viewport.value,
}))

const focused = ref(false)
// Android Back dismisses the IME without blurring the textarea.
const typing = computed(() => focused.value && (!isNativePlatform() || keyboardVisible.value))
const pictureMode = ref('pictures')
const marks = ['，', '。', '“”', '？', '！', '：', '……', '——']
function insertMark(mark) {
  const el = input.value
  if (composing.value || !el || document.activeElement !== el) return
  const { selectionStart: start, selectionEnd: end } = el
  const pair = mark === '“”'
  const value = pair ? '“' + el.value.slice(start, end) + '”' : mark
  replaceText(start, end, value, pair)
  cursorChanged()
}
function finishText() {
  focused.value = false
  void flush()
}
watch(
  input,
  async (el) => {
    const tool = window.history.state?.writingTool
    if (!tool || !el) return
    window.history.replaceState({ ...window.history.state, writingTool: null }, '')
    await nextTick()
    if (input.value !== el) return
    if (tool === 'assistant') await showDock()
    if (tool.turnId) await start(tool)
    if (tool === 'world' && !isNote) await show('world')
    if (tool === 'pictures') await openPictures()
    if (tool === 'draw') {
      pictureMode.value = 'draw'
      await show('pictures')
    }
  },
  { flush: 'post' },
)
function openPictures() {
  pictureMode.value = 'pictures'
  return show('pictures')
}

function saveNow() {
  close()
  return flush()
}

function editText(event) {
  edit(event)
  track()
}
function cursorChanged() {
  queue(false)
  track()
}
async function close() {
  if (panel.value === 'pictures' && tool.value?.flush && !(await tool.value.flush())) return
  if (panel.value === 'notes' && tool.value && !(await tool.value.commit())) return
  panel.value = ''
  problem.value = ''
}
async function jump({ chapter, match, fromAssistant,turnId }) {
  const { start, end, revision } = match
  if (chapter.key !== entry.value.key) {
    if (fromAssistant && turnId) window.history.replaceState({...window.history.state,writingTool:{turnId}},'')
    const issue = await router[fromAssistant ? 'push' : 'replace']({
      path: locationFor(chapter),
      state: { fromAssistant:!!fromAssistant, passage: { start, end, revision, key: chapter.key } },
    })
    if (issue) return
    close()
    return
  }
  if (text.value !== chapter.value.content) throw Error('正文已改动，请重新核对。')
  resumeTyping.value = true
  close()
  await nextTick()
  selectSource(match)
}
const fromAssistant = Boolean(window.history.state?.fromAssistant)
const fromArchive = Boolean(window.history.state?.fromArchive)
async function back() {
  if (fromArchive || fromAssistant) return router.back()
  await router.replace(isNote ? '/writing?tab=notes' : '/writing')
}
function systemBack(event) {
  if (event.defaultPrevented || panel.value) return
  event.preventDefault()
  if (open.value) {
    if (dock.value) dock.value.goBack()
    else dismiss()
    return
  }
  void back()
}
onMounted(() => {
  window.addEventListener('pinax:mobile-back', systemBack)
  if (!isNote) {
    library.read(keyFor('book', bookId)).then(
      (row) => {
        volume.value = row.value
      },
      (e) => notice(e.message),
    )
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('pinax:mobile-back', systemBack)
})

async function show(name) {
  if (loading.value || composing.value) return
  if (!panel.value) resumeTyping.value = name === 'type' && focused.value
  loading.value = true
  try {
    const el = input.value
    selection.value = { start: el.selectionStart, end: el.selectionEnd }
    if (!(await flush())) return
    if (name === 'chapters') heads.value = await library.list()
    if (name === 'new') draftTitle.value = nextChapterTitle(chapters.value)
    if (name === 'rename') draftTitle.value = title.value
    problem.value = ''
    panel.value = name
  } catch (e) {
    notice(e.message)
  } finally {
    loading.value = false
  }
}

async function submitTitle() {
  if (loading.value || !draftTitle.value.trim()) return
  loading.value = true
  try {
    if (panel.value === 'new') {
      const next = await library.append(bookId, draftTitle.value)
      await router.replace({ path: locationFor(next), query: { new: '1' } })
    } else await rename(draftTitle.value)
    close()
  } catch (e) {
    if (e.committed?.kind === 'chapter') {
      await router.replace(locationFor(e.committed))
      return
    }
    problem.value = e.message
  } finally {
    loading.value = false
  }
}

async function addNote(note, withPhotos) {
  if (loading.value) return
  loading.value = true
  try {
    const extra = withPhotos
      ? note.photos.filter((p) => !photos.value.some((item) => item.hash === p.hash))
      : []
    if (!extra.length && !note.value.content) {
      problem.value = '这条速记只有图片，当前没有可插入的内容。'
      return
    }
    resumeTyping.value = true
    await close()
    await nextTick()
    input.value.setSelectionRange(selection.value.start, selection.value.end)
    if (note.value.content) insertNote(note)
    if (extra.length) await updatePhotos((list) => ({ photos: list.concat(extra) }))
  } catch (e) {
    notice(e.message)
  } finally {
    loading.value = false
  }
}

function matches() {
  const el = input.value
  const { start, end } = selection.value
  return (
    panel.value === 'pictures' &&
    el &&
    !composing.value &&
    el.value === entry.value.value.content &&
    el.selectionStart === start &&
    el.selectionEnd === end
  )
}
async function applyTrial(item) {
  const el = input.value
  const { start, end, replacement } = trialEdit({ ...item, value: item.text })
  if (el.value.slice(start, end) === replacement) throw Error('这次试写与原文相同。')
  el.focus({ preventScroll: true })
  replaceText(start, end, replacement)
  resumeTyping.value = true
  close()
  await flush()
}

async function deleteChapter() {
  try {
    await showConfirmDialog({
      title: '删除本章',
      message: '同时移除本章独用的参考图。',
      confirmButtonText: '删除',
    })
  } catch {
    return
  }
  try {
    const row = entry.value
    await library.remove({ key: row.key, revision: row.value.revision })
  } catch (e) {
    if (!('committed' in e)) {
      problem.value = e.message
      return
    }
  }
  entry.value = null
  await router.replace('/writing')
}
</script>
<template>
  <main class="manuscript-page" :data-face="options.face" :style="pageStyle">
    <header class="writing-bar">
      <button :aria-label="fromAssistant ? '返回原句' : fromArchive ? '返回档案' : '返回写作'" @click="back"><InkIcon name="caret-left" /></button>
      <component
        :is="isNote ? 'div' : 'button'"
        class="headline"
        :disabled="!entry"
        :aria-label="isNote ? undefined : '章节目录'"
        @click="!isNote && show('chapters')"
      >
        <strong>{{ isNote ? '速记' : pastHeading ? title || '未命名章节' : volume?.title }}</strong>
        <small v-if="entry"><span>{{ count.toLocaleString() }} 字</span><span>{{ state }}</span></small>
      </component>
      <ReadingOrigin v-if="isNote && entry?.value.readingOrigin" :origin="entry.value.readingOrigin" />
      <button
        aria-label="撤销"
        :aria-disabled="!canUndo || composing"
        @mousedown.prevent
        @click="historyCommand('undo')"
      >
        <InkIcon name="arrow-arc-left" />
      </button>
      <button
        aria-label="重做"
        :aria-disabled="!canRedo || composing"
        @mousedown.prevent
        @click="historyCommand('redo')"
      >
        <InkIcon name="arrow-arc-right" />
      </button>
      <button
        class="font-tool"
        aria-label="正文排版"
        :disabled="!entry || composing"
        @mousedown.prevent
        @click="show('type')"
      >
        <InkIcon name="text-aa" />
      </button>
      <button
        v-if="!isNote"
        class="find-tool"
        aria-label="搜索本书"
        :disabled="!entry || composing"
        @click="show('find')"
      >
        <InkIcon name="magnifying-glass" />
      </button>
      <button aria-label="更多" :disabled="!entry || composing" @click="show('more')">
        <InkIcon name="dots-three" />
      </button>
    </header>
    <div v-if="error" class="writing-error">
      <span role="alert">{{ error }}</span>
      <template v-if="entry">
        <button v-if="conflict" @click="keepCopy">另存速记</button>
        <button v-else @click="flush">重试</button>
        <button @click="copyText">导出</button>
      </template>
    </div>
    <template v-if="entry">
      <div class="paper">
        <div v-if="!isNote" class="opener" ref="opener" :class="{ pictured, lengthy: title.length > 40 }">
          <img v-if="art.length" :src="art[0]" alt="" @load="artLoaded" />
          <button @click="show('rename')" aria-label="修改章名" :title="title" :tabindex="pastHeading ? -1 : 0">
            <span v-if="heading.number" class="ordinal">{{ heading.number }}</span><span>{{ heading.name }}</span>
          </button>
        </div>
        <textarea
          class="writing-input"
          ref="input"
          :readonly="panel === 'new'"
          :aria-label="isNote ? '速记内容' : '章节正文'"
          :placeholder="isNote ? '写下刚刚想到的那句话…' : '从这里落笔…'"
          spellcheck="false"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          @compositionstart="compositionStart"
          @compositionend="compositionEnd"
          @keydown="historyKey"
          @beforeinput="beforeEdit"
          @input="editText"
          @selectionchange="cursorChanged"
          @select="cursorChanged"
          @click="cursorChanged"
          @scroll.passive="onScroll"
          @keyup="queue(false)"
          @focus="focused = true"
          @blur="finishText"
        ></textarea>
        <ProposedText
          v-if="open && !focused && !composing && dock?.revision"
          :input="input"
          :selection="target.selection"
          :parts="dock.revision"
        />
      </div>
      <ManuscriptDock
        v-if="target"
        ref="dock"
        :key="target.serial"
        :chapter="target.row"
        :selection="target.selection"
        :intent="target.intent"
        :selected="selected"
        :open="open"
        :moved="moved"
        :changed="changed"
        :matches="matchesDock"
        :apply="apply"
        :photos="updatePhotos"
        :jump="jump"
        @fold="open = false"
        @dismiss="dismiss"
        @locate="locate"
        @reveal="reveal"
        @restart="start"
      />
      <footer v-show="!open || !dock" class="writing-tools" :class="{ typing }">
        <template v-if="typing">
          <div class="marks" role="group" aria-label="常用标点">
            <button
              v-for="mark in marks"
              :key="mark"
              :aria-label="mark === '“”' ? '成对引号' : mark"
              :aria-disabled="composing"
              @mousedown.prevent
              @click="insertMark(mark)"
            >
              {{ mark }}
            </button>
          </div>
        </template>
        <template v-else>
          <button v-if="!isNote" @click="show('chapters')"><InkIcon name="list-bullets" />章节</button>
          <button v-if="!isNote" @click="show('notes')"><InkIcon name="note-pencil" />速记</button>
          <button v-if="!isNote" @click="show('world')"><InkIcon name="book-open-text" />设定</button>
          <button aria-label="参考图" @click="openPictures">
            <InkIcon name="images" />{{ isNote ? '参考图' : '配图' }}
          </button>
        </template>
        <button
          @mousedown.prevent
          @click="showDock"
          :aria-disabled="composing"
          :class="{ pending: dock?.hasWork }"
          aria-label="助手"
        >
          <InkIcon name="chat-teardrop-text" /><span v-if="!typing">助手</span>
        </button>
        <button v-if="typing" aria-label="收起键盘" @mousedown.prevent @click="input.blur()">
          <InkIcon name="caret-down" />
        </button>
      </footer>
    </template>
    <Sheet
      :show="!!panel"
      :title="panelTitle"
      :return-focus="resumeTyping ? input : null"
      :full="panel === 'pictures' && tool?.chat"
      :context="title"
      :stretch="['chapters', 'notes', 'world', 'find'].includes(panel) || tool?.stretch"
      :go-back="tool?.back"
      @close="close"
    >
      <template v-if="tool?.back" #leading>
        <button class="tool-back" aria-label="上一级" @click="tool.back"><InkIcon name="caret-left" /></button>
      </template>
      <section v-if="panel === 'type'" class="stack" @change="saveOptions">
        <ReadingType
          v-model:face="options.face"
          v-model:font="options.font"
          v-model:leading="options.leading"
        />
      </section>
      <WorldLookup
        v-else-if="panel === 'world'"
        ref="tool"
        :chapter="entry"
        :selection="selection"
        :jump="jump"
        @scene="setScene"
      />
      <CreativeTools
        v-else-if="panel === 'pictures'"
        ref="tool"
        :start="pictureMode"
        :chapter="entry"
        :selection="selection"
        :matches="matches"
        :apply-trial="applyTrial"
        :apply="updatePhotos"
        :jump="jump"
      />
      <FindPassage v-else-if="panel === 'find'" ref="tool" :chapter="entry" :jump="jump" @close="close" />
      <template v-else-if="panel === 'chapters'">
        <button class="quiet" @click="panel = 'find'"><InkIcon name="magnifying-glass" />查找正文</button>
        <div class="writing-item" v-for="item in chapters" :key="item.id">
          <button class="pick" :disabled="item.id === chapterId" @click="router.replace(locationFor(item))">
            <span>{{ item.title || '未命名章节' }}</span>
          </button>
          <small>{{ item.count.toLocaleString() }} 字</small>
        </div>
      </template>
      <form v-else-if="panel === 'rename' || panel === 'new'" class="stack" @submit.prevent="submitTitle">
        <input aria-label="章名" placeholder="章名" v-model="draftTitle" maxlength="120" />
        <button class="action" :disabled="loading || !draftTitle.trim()">
          {{ panel === 'rename' ? '保存' : '开始写作' }}
        </button>
      </form>
      <CollectNote v-else-if="panel === 'collect'" ref="tool" :note="entry"
        @back="panel = 'more'" @saved="(id, entryId) => showInArchive(router, id, entryId)" />
      <ChapterNotes v-else-if="panel === 'notes'" ref="tool" :book-id="bookId" :insert="addNote" />
      <div v-else-if="panel === 'more'" class="writing-actions">
        <small>{{ count.toLocaleString() }} 字 · {{ state === '已保存' ? '已存本机' : state }}</small>
        <button v-if="isNote && entry.seq" @click="show('collect')"><InkIcon name="book-open-text" />收为设定</button>
        <button @click="show('type')"><InkIcon name="text-aa" />正文排版</button>
        <button :disabled="saving || composing" @click="saveNow"><InkIcon name="check" />保存到本机</button>
        <button v-if="!isNote" @click="show('find')"><InkIcon name="magnifying-glass" />查找正文</button>
        <button v-if="!isNote" @click="show('rename')"><InkIcon name="pencil-line" />修改章名</button>
        <button v-if="!isNote" @click="router.push({ path: '/writing/relay', query: { book: bookId } })">
          <InkIcon name="devices" />电脑接力
        </button>
        <button
          v-if="!isNote"
          @click="
            router.push({
              path: '/writing/release/' + encodeURIComponent(bookId),
              query: { chapter: chapterId },
            })
          "
        >
          <InkIcon name="paper-plane-right" />选章发布
        </button>
        <button :disabled="!text" @click="copyText">
          <InkIcon name="download-simple" />导出{{ isNote ? '速记' : '本章' }} TXT
        </button>
        <button v-if="!isNote" class="danger" @click="deleteChapter"><InkIcon name="trash" />删除本章</button>
      </div>
      <p role="alert" v-if="problem">{{ problem }}</p>
      <template #footer>
        <button v-if="panel === 'chapters'" class="link append" @click="show('new')"><InkIcon name="plus" />新建章节</button>
      </template>
    </Sheet>
  </main>
</template>
<style scoped>
.manuscript-page {
  position: fixed;
  inset: 0;
  width: min(var(--page), 100%);
  margin: 0 auto;
  height: 100dvh;
  container: manuscript / inline-size;
  display: flex;
  flex-direction: column;
  background: var(--surface-workbench);
  padding: var(--safe-top) env(safe-area-inset-right) var(--safe-bottom) env(safe-area-inset-left);
}
.writing-bar,
.writing-tools {
  display: flex;
  align-items: center;
  flex: none;
  min-height: 48px;
  padding: 0 6px;
  gap: 0;
}
.writing-bar {
  height: 60px;
  border-bottom: 1px solid var(--hairline-soft);
  padding-inline: max(2px, var(--gutter) - 15px);
}
.writing-bar svg {
  width: 23px;
  height: 23px;
}
.writing-bar > button:not(.headline) {
  padding: 0;
  flex: 0 0 48px;
  min-height: 48px;
}
.writing-bar .font-tool svg {
  width: 26px;
  height: 26px;
}
@container manuscript (width < calc(298px + 5.5em)) {
  .writing-bar .find-tool { display: none; }
}
@container manuscript (width < calc(250px + 5.5em)) {
  .writing-bar .font-tool { display: none; }
}
.headline {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: stretch;
  text-align: left;
  gap: 2px;
  container-type: inline-size;
}
.headline strong {
  font-weight: 600;
  line-height: 1.35;
  font-size: 15px;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.writing-bar .headline small {
  display: flex;
  font-size: 12px;
  line-height: 1.45;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.headline small span:first-child {
  text-overflow: ellipsis;
  overflow: hidden;
}
.headline small span + span::before {
  content: '·';
  margin-inline: 4px;
}
@container (width < 84px) {
  .headline small span:first-child, .headline small span + span::before { display: none; }
}
.writing-bar button:disabled,
.writing-bar [aria-disabled='true'],
.writing-tools [aria-disabled='true'] {
  opacity: 0.36;
}
.writing-error {
  padding: 0 var(--gutter);
}
.paper {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  container-type: size;
  --heading-size: calc(60px + min(20px, var(--gutter)));
}
.opener {
  position: absolute;
  inset: 0 0 auto;
  padding: 24px var(--gutter) min(20px, var(--gutter));
  isolation: isolate;
  pointer-events: none;
}
.opener img {
  position: absolute;
  inset: 0 0 0 auto;
  width: 70%;
  height: 100%;
  object-fit: cover;
  z-index: -1;
  visibility: hidden;
  mask-image:
    linear-gradient(to right, transparent, #0003 35%, black 94%),
    linear-gradient(transparent, black 20%, black 68%, transparent);
  mask-composite: intersect;
}
.opener.pictured img { visibility: visible; }
.opener button {
  position: relative;
  display: block;
  max-width: 100%;
  min-height: 0;
  padding: 0;
  text-align: left;
  overflow-wrap: anywhere;
  pointer-events: auto;
  font: 700 26px/36px var(--book-type);
  text-wrap: balance;
  line-break: strict;
}
.opener button::before {
  content: '';
  position: absolute;
  inset: -6px -5px;
  min-height: 48px;
}
.opener .ordinal {
  display: inline-block;
  margin-right: .8em;
  color: var(--text-secondary);
  font: 550 15px/1.4 var(--font-interface);
  vertical-align: .12em;
  white-space: nowrap;
}
.opener.pictured:not(.lengthy) {
  padding-top: clamp(40px, 9svh, 84px);
}
.opener.pictured:not(.lengthy) button {
  max-width: 76%;
  text-shadow: 0 0 6px var(--surface-workbench), 0 0 12px var(--surface-workbench);
}
.opener.lengthy button {
  font-size: 18px;
  line-height: 26px;
}
.opener.lengthy img { opacity: .18; }
.manuscript-page textarea.writing-input {
  display: block;
  height: 100%;
  min-height: 0;
  width: 100%;
  resize: none;
  outline: none;
  border: 0;
  padding: 13px var(--gutter) 20px;
  background: transparent;
  border-radius: 0;
  font: var(--writing-size) / var(--writing-leading) var(--font-body);
  color: var(--text-primary);
  caret-color: var(--accent);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.manuscript-page .opener + textarea.writing-input {
  padding-top: var(--heading-size);
}
@container (height < 410px) {
  .opener.pictured:not(.lengthy) {
    padding-top: 24px;
  }
}
@container (height < 360px) {
  .opener {
    display: none;
  }
  .manuscript-page .opener + textarea.writing-input {
    padding-top: 6px;
  }
}
.writing-input {
  line-break: strict;
  text-spacing-trim: trim-start;
  text-autospace: no-autospace;
}
.writing-input::placeholder {
  color: var(--text-muted);
}
.manuscript-page textarea.writing-input:not(:focus) {
  --marked-line: color-mix(in srgb, var(--accent) 16%, transparent);
  background: var(--marked-range, transparent);
}
.writing-input::selection {
  color: var(--text-primary);
  background: color-mix(in srgb, var(--accent) 28%, var(--surface-workbench));
}
.writing-tools {
  border-top: 1px solid var(--hairline-soft);
  color: var(--text-secondary);
  font-size: 13px;
}
.sheet header .tool-back {
  margin-left: -12px;
  margin-right: 0;
}
.writing-tools {
  min-height: 56px;
  padding: 0 8px;
}
.writing-tools:not(.typing) svg {
  width: 23px;
  height: 23px;
}
.writing-tools:not(.typing) button {
  flex: 1;
  flex-direction: column;
  gap: 3px;
  padding: 5px 0;
  line-height: 1.2;
  min-height: 52px;
  font-weight: 500;
  font-size: 12px;
  color: var(--text-primary);
}
.writing-tools button:active {
  background: var(--accent-light);
  border-radius: 10px;
}
.writing-tools.typing {
  color: var(--text-primary);
  min-height: 48px;
  padding-inline: 3px;
}
.writing-tools.typing button {
  min-height: 48px;
}
.writing-tools.typing > button {
  min-width: 48px;
}
.marks {
  display: flex;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: none;
  scroll-snap-type: x mandatory;
  flex: 1;
  container-type: inline-size;
  border-right: 1px solid var(--hairline-soft);
}
.marks::-webkit-scrollbar {
  display: none;
}
.marks button {
  scroll-snap-align: start;
  flex: 0 0 25%;
  padding: 0;
  white-space: nowrap;
  line-height: 1;
  font: 500 19px/1 var(--font-body);
}
.marks button:nth-child(-n + 2) {
  text-indent: 0.4em;
}
@container (min-width: 240px) {
  .marks button {
    flex-basis: 20%;
  }
}
@container (min-width: 288px) {
  .marks button {
    flex-basis: calc(100% / 6);
  }
}
@container (min-width: 336px) {
  .marks button {
    flex-basis: calc(100% / 7);
  }
}
@container (min-width: 384px) {
  .marks button {
    flex-basis: 12.5%;
  }
}
.writing-tools .pending {
  position: relative;
}
.writing-tools .pending::after {
  content: '';
  position: absolute;
  top: 6px;
  right: 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}
.writing-tools svg {
  width: 20px;
  height: 20px;
}
.append {
  margin-top: 8px;
  flex: none;
}
@media (max-height: 480px) {
  .writing-bar {
    height: 50px;
  }
  .writing-tools:not(.typing) button {
    min-height: 44px;
    gap: 1px;
  }
  .writing-bar,
  .writing-tools {
    min-height: 44px;
  }
  .manuscript-page textarea.writing-input {
    padding-bottom: 6px;
  }
}
</style>
