<script setup>
import PunctuationBar from './PunctuationBar.vue'
import ManuscriptHeader from './ManuscriptHeader.vue'
import { useManuscriptTools } from './useManuscriptTools'
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { useKeyboard } from '../../shell/runtime/lifecycle'
import { useRouter } from 'vue-router'
import InkIcon from '../../shell/ui/InkIcon.vue'
import ReadingType from '../../reading/public/ReadingType.vue'
import { useChapterArt } from '../art/useChapterArt'
import { options, saveOptions } from '../../shell/runtime/theme'
import { locationFor } from '../public/locations'
import { useManuscriptDock } from '../assistant/useManuscriptDock'
import ProposedText from '../assistant/ProposedText.vue'
import { useManuscript } from './useManuscript'
import Sheet from '../../shell/ui/Sheet.vue'
import { showInArchive } from '../../world/public/worldChoice'
const CollectNote = defineAsyncComponent(() => import('./CollectNote.vue'))
import { usePageViewport, useAssistantBack } from '../../shell/runtime/usePageViewport'
import '../writing.css'

useAssistantBack(() => (!fromArchive && !fromAssistant) || !!panel.value || open.value)
const router = useRouter()
const FindPassage = defineAsyncComponent(() => import('./FindPassage.vue'))
const ChapterNotes = defineAsyncComponent(() => import('./ChapterNotes.vue'))
const WorldLookup = defineAsyncComponent(() => import('../world/WorldLookup.vue'))
const ManuscriptDock = defineAsyncComponent(() => import('../assistant/ManuscriptDock.vue'))
const CreativeTools = defineAsyncComponent(() => import('../art/CreativeTools.vue'))
const manuscript = useManuscript()
const {
  isNote,
  bookId,
  chapterId,
  entry,
  title,
  text,
  count,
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
  insertMark,
  beforeEdit,
  compositionStart,
  compositionEnd,
  queue,
  updatePhotos,
  setScene,
  selectSource,
  flush,
  copyText,
  keepCopy,
  conflict,
} = manuscript
const viewport = usePageViewport()
const { focused, typing } = useKeyboard()
const {
  tool, selection, panel, draftTitle, loading, problem, resumeTyping, chapters, volume, heading,
  panelTitle, pictureMode, openPictures, saveNow, close, jump, show, submitTitle, addNote, matches, applyTrial,
  deleteChapter,
} = useManuscriptTools(manuscript, focused)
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
const pageStyle = computed(() => ({
  '--writing-size': options.font + 'px',
  '--writing-leading': options.leading,
  ...viewport.value,
}))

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
function editText(event) {
  edit(event)
  track()
}
function cursorChanged() {
  queue(false)
  track()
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
})
onBeforeUnmount(() => {
  window.removeEventListener('pinax:mobile-back', systemBack)
})

</script>
<template>
  <main class="manuscript-page" :data-face="options.face" :style="pageStyle">
    <ManuscriptHeader
      v-bind="{ isNote, fromAssistant, fromArchive, pastHeading, volume, title, count, state, entry, composing, canUndo, canRedo }"
      @show="show" @move="historyCommand" @back="back"
    />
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
        <PunctuationBar v-if="typing" :composing="composing" @insert="insertMark($event); cursorChanged()" />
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
      <section v-if="panel === 'type'" class="stack">
        <ReadingType
          @commit="saveOptions"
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
.writing-tools {
  display: flex;
  align-items: center;
  flex: none;
  min-height: 48px;
  padding: 0 6px;
  gap: 0;
}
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
  .writing-tools:not(.typing) button {
    min-height: 44px;
    gap: 1px;
  }
  .writing-tools {
    min-height: 44px;
  }
  .manuscript-page textarea.writing-input {
    padding-bottom: 6px;
  }
}
</style>
