<script setup>
import './chapterInput'
import PunctuationBar from './PunctuationBar.vue'
import HistoryButtons from './HistoryButtons.vue'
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
import { useChapterArt } from '../art/useChapterArt'
import { options } from '../../shell/runtime/theme'
import { useManuscriptDock } from '../assistant/useManuscriptDock'
import ProposedText from '../assistant/ProposedText.vue'
import { useManuscript } from './useManuscript'
import { usePageViewport, useAssistantBack } from '../../shell/runtime/usePageViewport'
import ManuscriptPanels from './ManuscriptPanels.vue'
import '../writing.css'

useAssistantBack(() => (!fromArchive && !fromAssistant) || !!panel.value || open.value || quiet.value || replacing.value)
const ReplaceBar = defineAsyncComponent(() => import('./ReplaceBar.vue'))
const replaceBar = ref()
const searchSeed = ref(null)
const quiet = ref(false)
const replacing = computed(() => searchSeed.value !== null)
const router = useRouter()
const ManuscriptDock = defineAsyncComponent(() => import('../assistant/ManuscriptDock.vue'))
const manuscript = useManuscript()
const {
  isNote,
  entry,
  title,
  text,
  count,
  error,
  composing,
  state,
  input,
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
  selectSource,
  flush,
  copyText,
  keepCopy,
  conflict,
} = manuscript
const viewport = usePageViewport()
const { focused, typing } = useKeyboard()
const tools = useManuscriptTools(manuscript, focused)
const { panel, loading, resumeTyping, volume, heading, pictureMode, openPictures, jump, show, applyTrial } = tools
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
// Hand off a live keyboard once, including the first asynchronous mount.
watch([open, dock], ([visible, view]) => {
  if (visible && typing.value && !composing.value && document.activeElement === input.value) {
    view?.prompt?.focus({ preventScroll: true })
  }
}, { flush: 'post' })
function writingMode(mode, query) {
  if (!entry.value || composing.value || loading.value) return
  const el = input.value
  open.value = false
  resumeTyping.value = false
  panel.value = ''
  if (mode === 'replace') {
    const selected = el.value.slice(el.selectionStart, el.selectionEnd)
    searchSeed.value = query ?? (selected.length <= 240 && !selected.includes('\n') ? selected : '')
  } else {
    quiet.value = true
    el.focus({ preventScroll: true })
  }
}
function exitMode() {
  if (replacing.value) {
    if (replaceBar.value) replaceBar.value.close()
    else searchSeed.value = null
  } else if (quiet.value) quiet.value = false
  else return false
  return true
}
function keyboard(event) {
  if (event.isComposing || panel.value || composing.value) return
  if (event.key === 'Escape' && exitMode()) event.preventDefault()
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'h' && !replacing.value && event.target === input.value) {
    event.preventDefault()
    writingMode('replace')
  }
}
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
  '--tracking': options.tracking / 100 + 'em',
  '--paragraph-gap': options.paragraphGap + 'em',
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
  const query = isNote ? { tab: 'notes', book: history.state?.writingBook } : { book: manuscript.bookId }
  await router.replace({ path: '/writing', query })
}
function systemBack(event) {
  if (event.defaultPrevented || panel.value) return
  event.preventDefault()
  if (exitMode()) return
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
  <main class="manuscript-page" @keydown="keyboard" :data-face="options.face" :style="pageStyle">
    <header v-if="quiet || replacing" class="quiet-tools">
      <button v-if="quiet" aria-label="退出专注" @mousedown.prevent @click="quiet = false"><InkIcon name="arrows-out-simple"/></button>
      <small>{{ count.toLocaleString() }} 字 · {{ state }}</small>
      <HistoryButtons v-if="!replacing" :can-undo="canUndo" :can-redo="canRedo" :composing="composing" @move="historyCommand" />
      <strong v-else>{{ isNote ? '速记' : '本章' }} · 查找替换</strong>
    </header>
    <ManuscriptHeader v-else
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
        <component
          :is="isNote ? 'textarea' : 'pinix-chapter'"
          class="writing-input"
          :contenteditable="isNote ? undefined : panel === 'new' ? 'false' : 'plaintext-only'"
          :role="isNote ? undefined : 'textbox'"
          aria-multiline="true"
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
          @focus="focused = true; searchSeed = null"
          @blur="finishText"
        />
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
      <ReplaceBar v-if="replacing" ref="replaceBar" :input="input" :text="text" :note="isNote" :seed="searchSeed"
        :blocked="composing || conflict" @change="manuscript.replaceText" @close="searchSeed = null" />
      <footer v-show="!replacing && (!open || !dock) && (!quiet || typing)" class="writing-tools" :class="{ typing }">
        <PunctuationBar v-if="typing" :composing="composing" @insert="insertMark($event); cursorChanged()" />
        <template v-else>
          <button v-if="!isNote" @click="show('chapters')"><InkIcon name="list-bullets" />章节</button>
          <button v-if="!isNote" @click="show('notes')"><InkIcon name="note-pencil-duotone" />速记</button>
          <button v-if="!isNote" @click="show('world')"><InkIcon name="book-open-text-duotone" />设定</button>
          <button aria-label="参考图" @click="openPictures">
            <InkIcon name="images-duotone" />{{ isNote ? '参考图' : '配图' }}
          </button>
        </template>
        <button
          v-if="!quiet"
          @mousedown.prevent
          @click="showDock"
          :aria-disabled="composing"
          :class="{ pending: dock?.hasWork }"
          aria-label="助手"
        >
          <InkIcon name="chat-teardrop-text-duotone" /><span v-if="!typing">助手</span>
        </button>
        <button v-if="typing" aria-label="收起键盘" @mousedown.prevent @click="input.blur()">
          <InkIcon name="caret-down" />
        </button>
      </footer>
    </template>
    <ManuscriptPanels :manuscript="manuscript" :tools="tools" @mode="writingMode" />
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
.quiet-tools {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 max(3px, var(--gutter) - 12px);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.quiet-tools small { margin: 0 auto 0 4px; font-size: 12px; }
.quiet-tools strong { font-size: 13px; margin-right: 12px; }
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
  padding: 20px var(--gutter) min(14px, var(--gutter));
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
  font: 600 15px/1.4 var(--book-type);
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
.manuscript-page .writing-input {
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
.manuscript-page .opener + .writing-input {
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
  .manuscript-page .opener + .writing-input {
    padding-top: 6px;
  }
}
.writing-input {
  line-break: strict;
  text-spacing-trim: trim-start;
  text-autospace: no-autospace;
}
pinix-chapter.writing-input {
  text-spacing-trim: space-first;
  letter-spacing: var(--tracking);
  overflow-anchor: none;
  touch-action: manipulation;
  scroll-padding-block: 1lh;
  user-select: text;
  -webkit-user-select: text;
}
pinix-chapter :deep(> div) {
  text-indent: calc(2em + 2 * var(--tracking));
  min-height: 1lh;
}
/* The new line gets its gap on Enter. An authored blank already supplies space. */
pinix-chapter :deep(> div:not(:has(br)) + div:is(:not(:has(br)), :last-child)) {
  margin-top: var(--paragraph-gap);
}
pinix-chapter :deep(> [data-indented]) { text-indent: 0; }
pinix-chapter[data-empty]::before {
  position: absolute;
  margin-inline-start: calc(2em + 2 * var(--tracking));
  content: attr(placeholder);
  pointer-events: none;
  color: var(--text-muted);
}
.writing-input::placeholder {
  color: var(--text-muted);
}
.manuscript-page .writing-input:not(:focus) {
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
.writing-tools {
  min-height: 58px;
  padding: 0 6px;
  box-shadow: 0 -5px 20px rgb(0 0 0 / 2%);
}
.writing-tools:not(.typing) svg {
  width: 24px;
  height: 24px;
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
@media (max-height: 480px) {
  .writing-tools:not(.typing) button {
    min-height: 44px;
    gap: 1px;
  }
  .writing-tools {
    min-height: 44px;
  }
  .manuscript-page .writing-input {
    padding-bottom: 6px;
  }
}
</style>
