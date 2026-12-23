<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import {
  ChevronLeft,
  ChevronDown,
  Download,
  Search,
  Ellipsis,
  Images,
  MonitorSmartphone,
  Send,
  BookOpen,
  MessageSquareText,
  List,
  NotebookPen,
  PenLine,
  Plus,
  Trash2,
  Undo2,
  Redo2,
} from 'lucide-vue-next'
import { showConfirmDialog } from 'vant'
import { defaultWritingTitle } from '../../../shared/writingLanguage'
import { chapterTitleOrdinal, chineseChapterNumber } from '../../services/writing/writingChapterLabels'
import { library } from '../../services/writing/privateLibrary'
import { notice, options } from '../state'
import { displayDate, locationFor, recent } from './locations'
import { useManuscriptDock } from './useManuscriptDock'
import { useManuscript } from './useManuscript'
import { trialEdit } from '../trialText'
import Sheet from '../Sheet.vue'
import { usePageViewport, useAssistantBack } from '../usePageViewport'
import './writing.css'

useAssistantBack()
const router = useRouter()
const ReadingOrigin = defineAsyncComponent(() => import('../reading/ReadingOrigin.vue'))
const FindPassage = defineAsyncComponent(() => import('./FindPassage.vue'))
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
  withPhotos = ref(true),
  viewport = usePageViewport(),
  resumeTyping = ref(false)
const {
  dock,
  target,
  open,
  moved,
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
const notes = computed(() => {
  return heads.value
    .filter((h) => h.kind === 'note' && (!h.ideaBookId || h.ideaBookId === bookId))
    .sort(
      (a, b) => Number(b.ideaBookId === bookId) - Number(a.ideaBookId === bookId) || recent(b) - recent(a),
    )
})
const book = computed(() => heads.value.find((h) => h.kind === 'book' && h.id === bookId))
const chapters = computed(() => {
  const byId = new Map(
    heads.value.filter((h) => h.kind === 'chapter' && h.bookId === bookId).map((h) => [h.id, h]),
  )
  return book.value?.chapterIds.map((id) => byId.get(id)).filter(Boolean) || []
})
const panelTitle = computed(
  () =>
    ({
      chapters: book.value?.title || '章节',
      find: '查找正文',
      rename: '修改章名',
      new: '新建章节',
      notes: '插入速记',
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

function editText(event) {
  edit(event)
  dock.value?.fold()
}
function cursorChanged() {
  queue(false)
  track()
}
function focusText() {
  queue(false)
  dock.value?.fold()
}
function close() {
  panel.value = ''
  problem.value = ''
}
async function jump({ chapter, match }) {
  const { start, end, revision } = match
  if (chapter.key !== entry.value.key) {
    const issue = await router.replace({
      path: locationFor(chapter),
      state: { passage: { start, end, revision, key: chapter.key } },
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
async function back() {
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

async function show(name) {
  if (loading.value || composing.value) return
  if (!panel.value) resumeTyping.value = false
  loading.value = true
  try {
    const el = input.value
    selection.value = { start: el.selectionStart, end: el.selectionEnd }
    if (!(await flush())) return
    if (name === 'chapters' || name === 'notes') heads.value = await library.list()
    if (name === 'new') {
      const last = chapters.value.at(-1)?.title || ''
      const number = chapterTitleOrdinal(last)
      draftTitle.value =
        number && !/^第\s*\d/u.test(last)
          ? '第' + chineseChapterNumber(number + 1) + '章'
          : defaultWritingTitle('chapter', 'zh', (number || chapters.value.length) + 1)
    }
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

async function addNote(head) {
  if (loading.value) return
  loading.value = true
  try {
    const note = await library.read(head.key)
    const extra = withPhotos.value
      ? note.photos.filter((p) => !photos.value.some((item) => item.hash === p.hash))
      : []
    if (!extra.length && !note.value.content) {
      problem.value = '这条速记只有图片，当前没有可插入的内容。'
      return
    }
    resumeTyping.value = true
    close()
    await nextTick()
    if (note.value.content) insertNote(note)
    if (extra.length) await updatePhotos((list) => ({ photos: list.concat(extra) }))
  } catch (e) {
    notice(e.message)
  } finally {
    loading.value = false
  }
}

function historyCommand(command) {
  resumeTyping.value = true
  close()
  input.value.focus({ preventScroll: true })
  if (!document.execCommand(command)) notice(command === 'undo' ? '没有可以撤销的修改' : '没有可以重做的修改')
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
async function applyTrial(item, origin = selection.value) {
  const el = input.value
  const { start, end, replacement } = trialEdit({ ...item, value: item.text })
  if (el.value.slice(start, end) === replacement) throw Error('这次试写与原文相同。')
  el.focus({ preventScroll: true })
  el.setSelectionRange(start, end)
  // One native edit is one undo step, including when the keyboard is closed.
  if (document.activeElement !== el || !document.execCommand('insertText', false, replacement)) {
    el.setSelectionRange(origin.start, origin.end)
    throw Error('当前输入方式无法撤销这次插入，原文未改动。')
  }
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
  <main class="manuscript-page" :style="pageStyle">
    <header class="writing-bar">
      <button aria-label="返回写作" @click="back"><ChevronLeft /></button>
      <strong v-if="isNote">速记</strong>
      <button v-else class="writing-title" :disabled="!entry" aria-label="修改章名" @click="show('rename')">
        <span>{{ title || '未命名章节' }}</span
        ><ChevronDown />
      </button>
      <ReadingOrigin v-if="isNote && entry?.value.readingOrigin" :origin="entry.value.readingOrigin" />
      <span class="spacer"></span>
      <button
        v-if="entry"
        class="saved"
        :disabled="saving || composing"
        aria-label="保存到本机"
        @click="flush"
      >
        {{ state }}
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
        @beforeinput="beforeEdit"
        @input="editText"
        @selectionchange="cursorChanged"
        @select="queue(false)"
        @click="focusText"
        @scroll="queue(false)"
        @keyup="queue(false)"
        @blur="flush"
      ></textarea>
      <ManuscriptDock
        v-if="target"
        ref="dock"
        :key="target.serial"
        :chapter="target.row"
        :selection="target.selection"
        :draft="target.draft"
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
      <footer v-show="!open || !dock" class="writing-tools">
        <button v-if="!isNote" @click="show('chapters')"><List />章节</button>
        <button v-if="!isNote" @click="show('notes')"><NotebookPen />速记</button>
        <button v-if="!isNote" @click="show('world')"><BookOpen />设定</button>
        <button @mousedown.prevent @click="showDock" :class="{ pending: dock?.hasWork }" aria-label="助手">
          <MessageSquareText />助手
        </button>
        <button aria-label="参考图" @click="show('pictures')">
          <Images />配图<small v-if="photos.length">{{ photos.length }}</small>
        </button>
        <span v-if="isNote" class="spacer"></span>
        <small v-if="isNote">{{ count.toLocaleString() }} 字</small>
        <button aria-label="更多" @click="show('more')"><Ellipsis /></button>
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
        <button class="tool-back" aria-label="上一级" @click="tool.back"><ChevronLeft /></button>
      </template>
      <WorldLookup
        v-if="panel === 'world'"
        ref="tool"
        :chapter="entry"
        :selection="selection"
        :jump="jump"
        @scene="setScene"
      />
      <CreativeTools
        v-else-if="panel === 'pictures'"
        ref="tool"
        :start="panel"
        :chapter="entry"
        :selection="selection"
        :matches="matches"
        :apply-trial="applyTrial"
        :apply="updatePhotos"
        :jump="jump"
      />
      <FindPassage
        v-else-if="panel === 'find'"
        ref="tool"
        :chapter="entry"
        :jump="jump"
        @close="panel = 'chapters'"
      />
      <template v-else-if="panel === 'chapters'">
        <button class="quiet" @click="panel = 'find'"><Search />查找正文</button>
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
      <template v-else-if="panel === 'notes'">
        <p v-if="!notes.length" class="muted">在写作页记一句，或把已有速记归入这本书。</p>
        <label v-else-if="notes.some((n) => n.images.length)" class="row include-photos"
          >同时引用参考图
          <input type="checkbox" v-model="withPhotos" />
        </label>
        <div class="writing-item" v-for="item in notes" :key="item.key">
          <button class="pick" @click="addNote(item)">
            <span>{{ item.preview || '图片速记' }}</span>
            <small
              >{{ item.ideaBookId === bookId ? '本书构思 · ' : '' }}{{ displayDate(item) }}
              {{ item.images.length ? ' · ' + item.images.length + ' 张参考图' : '' }}</small
            >
          </button>
        </div>
      </template>
      <div v-else-if="panel === 'more'" class="writing-actions">
        <small>{{ count.toLocaleString() }} 字</small>
        <div class="row writing-history">
          <button @click="historyCommand('undo')"><Undo2 />撤销</button>
          <button @click="historyCommand('redo')"><Redo2 />重做</button>
        </div>
        <button v-if="!isNote" @click="show('rename')"><PenLine />修改章名</button>
        <button v-if="!isNote" @click="router.push({ path: '/writing/relay', query: { book: bookId } })">
          <MonitorSmartphone />电脑接力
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
          <Send />选章发布
        </button>
        <button :disabled="!text" @click="copyText">
          <Download />导出{{ isNote ? '速记' : '本章' }} TXT
        </button>
        <button v-if="!isNote" class="danger" @click="deleteChapter"><Trash2 />删除本章</button>
      </div>
      <p role="alert" v-if="problem">{{ problem }}</p>
      <template #footer>
        <button v-if="panel === 'chapters'" class="link append" @click="show('new')"><Plus />新建章节</button>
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
  display: flex;
  flex-direction: column;
  background: var(--surface-workbench);
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
    env(safe-area-inset-left);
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
.writing-bar strong {
  font-weight: 580;
  font-size: 17px;
}
.writing-bar .writing-title {
  justify-content: flex-start;
  font-size: 17px;
  font-weight: 570;
  padding: 0;
  max-width: calc(100% - 135px);
  gap: 4px;
}
.writing-title span {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.writing-title svg {
  width: 15px;
  color: var(--text-muted);
}
.writing-bar .saved {
  font-size: 12px;
  padding: 0 12px;
  white-space: nowrap;
  color: var(--text-secondary);
}
.writing-error {
  padding: 0 var(--gutter);
}
.manuscript-page textarea.writing-input {
  flex: 1;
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
.writing-bar small,
.writing-tools small {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.writing-tools button {
  padding-inline: 2px;
  gap: 4px;
  flex: 1 0 auto;
  font-size: 14px;
  white-space: nowrap;
}
.writing-tools button:last-child,
.writing-tools:has(.spacer) button {
  flex: none;
}
.writing-tools:has(.spacer) button:not(:last-child) {
  padding-inline: 10px;
}
.writing-tools small {
  color: var(--text-secondary);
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
  width: 18px;
}
.include-photos {
  min-height: 44px;
}
.writing-history {
  border-bottom: 1px solid var(--hairline-soft);
}
.append {
  margin-top: 8px;
  flex: none;
}
@media (max-width: 374px) {
  .writing-tools button {
    padding-inline: 2px;
    gap: 2px;
  }
  .writing-bar .writing-title {
    font-size: 16px;
  }
  .writing-tools:not(:has(.spacer)) button:not(:last-child) svg {
    display: none;
  }
}
@media (max-height: 480px) {
  .writing-bar,
  .writing-tools {
    min-height: 44px;
  }
  .manuscript-page textarea.writing-input {
    padding-block: 6px;
  }
}
</style>
