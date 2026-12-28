<script setup>
import { useAssistantBack } from '../shell/runtime/usePageViewport'
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { useWritingLibrary, useWritingPosition } from './useWritingLibrary'
import ChapterList from './editor/ChapterList.vue'
import NoteList from './editor/NoteList.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import BookCover from '../shell/ui/BookCover.vue'
import { notice } from '../shell/runtime/navigation'
import { me } from '../shell/runtime/scope'
import { drafts as submissionDrafts } from './public/drafts'
import Sheet from '../shell/ui/Sheet.vue'
import { showInArchive } from '../world/public/worldChoice'
const CollectNote = defineAsyncComponent(() => import('./editor/CollectNote.vue'))
const FindEntry = defineAsyncComponent(() => import('./editor/FindEntry.vue'))
import ImportManuscript from './ImportManuscript.vue'
import { locationFor, quickNote, nextChapterTitle } from './public/locations'
import './writing.css'

useAssistantBack()
const CreativeTools = defineAsyncComponent(() => import('./art/CreativeTools.vue'))
const tools = ref()
const router = useRouter(),
  route = useRoute()
const panel = ref(''),
  selected = shallowRef(null),
  title = ref(''),
  importer = ref(null)
const drafts = computed(() => (me.value ? submissionDrafts().summaries() : []))
const hasLegacy = 'writing_books' in localStorage || 'writing_notes' in localStorage
const {
  heads,
  tiles,
  problem,
  busy,
  loaded,
  books,
  notes,
  book,
  latest,
  stopped,
  art,
  artError,
  bookTitles,
  refresh,
  run,
  fileNote: attach,
  remove: deleteNote,
  rename,
  append,
  createBook,
  exportData,
} = useWritingLibrary(route, panel)
function choose(next) {
  panel.value = ''
  router.replace({ path: '/writing', query: { book: next.id } })
}
function changeTab(next) {
  if (tab.value === next) return list.value.scrollTo({ top: 0 })
  router.replace({ path: '/writing', query: { ...route.query, tab: next } })
}
function openResult(item, passage) {
  const target = item ? { path: locationFor(item) } : quickNote()
  const state = item?.kind === 'chapter' ? { resumeWriting: true } : { writingBook: book.value?.id }
  return router.push({ ...target, state: { ...state, passage } })
}
async function jot(event) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return openResult()
  const { x, y, width, height } = event.currentTarget.getBoundingClientRect()
  const page = document.documentElement
  page.style.setProperty('--jot-origin', (x + width / 2) + 'px ' + (y + height / 2) + 'px')
  page.classList.add('pinix-jot')
  try {
    await document.startViewTransition(() => openResult()).finished
  } finally {
    page.classList.remove('pinix-jot')
    page.style.removeProperty('--jot-origin')
  }
}
function createChapter() {
  title.value = nextChapterTitle(book.value.rows)
  panel.value = 'chapter'
}
function openTool(tool) {
  if (!latest.value) {
    panel.value = tool === 'assistant' ? 'trial' : 'draw'
    return
  }
  router.push({ path: locationFor(latest.value), state: { writingTool: tool } })
}
const tab = computed(() => (route.query.tab === 'notes' || !books.value.length ? 'notes' : 'books'))
const empty = computed(() => !books.value.length && !notes.value.length)
const list = ref()
useWritingPosition(list, book, notes, tab, loaded)
const sheetTitle = computed(
  () =>
    ({
      trial: tools.value?.title || '写作助手',
      draw: tools.value?.title || '图文助手',
      more: '写作选项',
      collect: tools.value?.title || '收为设定',
      choose: '切换作品',
      find: tab.value === 'notes' ? '查找速记' : '查找章节',
      chapter: '新建章节',
      create: '新建作品',
      rename: '修改书名',
      file: '归入作品',
      options: selected.value?.title || '速记',
    })[panel.value],
)

// Consume the shortcut once. A normal reopen still goes to the writing library.
watch([() => route.query.tool, loaded], async ([tool, ready]) => {
  if (!ready || !['assistant', 'draw'].includes(tool)) return
  const query = { ...route.query }
  delete query.tool
  if (!(await router.replace({ query })) && !panel.value) openTool(tool)
})
function showOptions(item) {
  selected.value = item
  panel.value = 'options'
}
function fileNote(bookId) {
  run(async () => {
    await attach(selected.value, bookId)
    panel.value = ''
  })
}
function openImport(mode) {
  panel.value = ''
  if (mode === 'legacy') importer.value.legacy()
  else importer.value.file()
}
async function imported(kind) {
  await refresh()
  if (kind) await router.replace('/writing?tab=' + (kind === 'note' ? 'notes' : 'books'))
}
function editName(create) {
  title.value = create ? '' : selected.value.title
  panel.value = create ? 'create' : 'rename'
}
function submitName() {
  if (!title.value.trim()) return
  run(async () => {
    if (panel.value === 'chapter') {
      const next = await append(title.value.trim())
      await router.push({ path: locationFor(next), query: { new: '1' } })
    } else if (panel.value === 'create') {
      const first = await createBook(title.value)
      await router.push({ path: locationFor(first), query: { new: '1' } })
    } else {
      await rename(selected.value.id, title.value)
    }
    panel.value = ''
  })
}
async function remove() {
  const item = selected.value
  const kind = item.kind === 'book' ? '作品及全部章节' : '速记'
  try {
    await showConfirmDialog({
      title: '删除' + kind,
      message: '从本机删除「' + (item.title || '图片速记') + '」及其独用参考图？',
      confirmButtonText: '删除',
    })
  } catch {
    return
  }
  panel.value = ''
  run(() => deleteNote(item))
}
function importDraft(id) {
  const draft = submissionDrafts().read(id)
  if (!draft) return notice('原账号没有这份待传修改。')
  panel.value = ''
  importer.value.submission(draft)
}
</script>

<template>
  <main class="writing-library" :class="{ bound: !empty }">
    <header class="bar">
      <h1>写作</h1>
      <button v-if="!empty && tab === 'books'" class="jot" @click="openResult()">
        <InkIcon name="note-pencil" />记一句
      </button>
      <button aria-label="助手" @click="openTool('assistant')"><InkIcon name="chat-text" /></button>
      <button aria-label="写作选项" @click="panel = 'more'"><InkIcon name="dots-three" /></button>
    </header>
    <div v-if="problem && !panel" class="writing-error">
      <span role="alert">{{ problem }}</span
      ><button @click="refresh">重试</button>
    </div>
    <template v-if="loaded">
      <section v-if="empty" class="first-page">
        <div class="beginnings">
          <button @click="editName(true)"><InkIcon name="file-plus-duotone" />新建作品<InkIcon name="arrow-right" /></button>
          <button @click="openResult()"><InkIcon name="note-pencil-duotone" />记一句<InkIcon name="arrow-right" /></button>
        </div>
        <div class="imports">
          <button @click="importer.file()"><InkIcon name="file-arrow-up" />导入书稿</button>
          <button @click="router.push('/writing/relay')"><InkIcon name="devices" />从电脑接稿</button>
        </div>
      </section>
      <template v-else>
        <div class="line-tabs">
          <template v-if="book">
            <button :aria-pressed="tab === 'books'" @click="changeTab('books')">章节</button>
            <button :aria-pressed="tab === 'notes'" @click="changeTab('notes')">速记</button>
          </template>
          <template v-else>
            <h2>速记</h2>
          </template>
          <span class="spacer" />
          <button v-if="tab === 'books' ? book?.rows.length > 1 : notes.length"
            :aria-label="tab === 'notes' ? '查找速记' : '查找章节'" @click="panel = 'find'">
            <InkIcon name="magnifying-glass" />
          </button>
          <button v-if="tab === 'notes' && notes.length" :aria-label="tiles ? '列表' : '卡片'" @click="tiles = !tiles">
            <InkIcon :name="tiles ? 'list' : 'squares-four'" />
          </button>
          <button v-if="!book" class="add" @click="editName(true)"><InkIcon name="plus" />新建作品</button>
          <button v-else-if="tab === 'books'" class="add" @click="createChapter">
            <InkIcon name="plus" />新章节
          </button>
        </div>
        <div ref="list" class="writing-pages">
          <template v-if="tab === 'books' && book">
            <ChapterList
              :book="book"
              :stopped="stopped"
              :image="artError ? '' : art[0]"
              @image-error="artError = '参考图无法显示'"
              @choose="panel = 'choose'"
              @open="openResult"
            />
            <small v-if="artError" role="alert">{{ artError }}</small>
          </template>
          <NoteList
            v-else
            :notes="notes"
            :tiles="tiles"
            :book-titles="bookTitles"
            @open="openResult"
            @options="showOptions"
          />
        </div>
        <button v-if="tab === 'notes'" class="note-plus" aria-label="记一句" @click="jot">
          <InkIcon name="plus" />
        </button>
      </template>
    </template>
    <p v-else-if="!problem" class="muted">正在打开本机稿件…</p>
    <Sheet
      :title="sheetTitle"
      :stretch="panel === 'find'"
      :show="!!panel"
      :full="panel === 'trial' || panel === 'draw'"
      :go-back="tools?.back"
      @close="panel = ''"
    >
      <template v-if="tools?.back" #leading>
        <button aria-label="上一级" @click="tools.back"><InkIcon name="caret-left" /></button>
      </template>
      <FindEntry v-if="panel === 'find'" focus :chapters="tab === 'books' ? book.rows : undefined"
        :notes="tab === 'notes' ? notes : undefined" :book-id="book?.id" :book-titles="bookTitles" @choose="openResult" />
      <CreativeTools v-else-if="panel === 'trial' || panel === 'draw'" ref="tools" :start="panel" />
      <CollectNote
        v-else-if="panel === 'collect'"
        ref="tools"
        :note="selected"
        @back="panel = 'options'"
        @saved="(id, entryId) => showInArchive(router, id, entryId)"
      />
      <div class="writing-actions" v-else-if="panel === 'more'">
        <button v-if="latest" @click="openTool('world')"><InkIcon name="book-open-text" />本书设定</button>
        <button v-if="tab === 'books' && book" @click="showOptions(book)"><InkIcon name="book-open" />管理这本书</button>
        <button @click="openTool('draw')"><InkIcon name="image-square" />试画</button>
        <button @click="router.push('/writing/relay')"><InkIcon name="devices" />电脑接力</button>
        <button @click="openImport('file')"><InkIcon name="file-arrow-up" />导入书稿或备份</button>
        <button :disabled="!heads.length || busy" @click="exportData()">
          <InkIcon name="download-simple" />备份私稿和参考图
        </button>
        <button v-if="hasLegacy" @click="openImport('legacy')">
          <InkIcon name="note-pencil" />导入旧版本机作品
        </button>
        <button v-for="d in drafts" :key="d.id" @click="importDraft(d.id)">
          <InkIcon name="note-pencil" />复制待传草稿「{{ d.title || '未命名' }}」
        </button>
        <button @click="router.push('/shelf?tab=草稿')">
          <InkIcon name="paper-plane-right" />社区投稿与草稿
        </button>
        <button @click="router.push('/shelf?tab=创作')"><InkIcon name="book-open" />已发布作品</button>
        <button @click="router.push('/settings')"><InkIcon name="gear-six" />偏好与账号</button>
        <small>私稿默认只存本机。卸载或清除数据前，请先把备份保存到应用外。</small>
      </div>
      <div v-else-if="panel === 'choose'">
        <div class="writing-actions">
          <button @click="editName(true)"><InkIcon name="plus" />新建作品</button>
        </div>
        <div class="writing-item" v-for="b in books" :key="b.key">
          <BookCover class="binding" :title="b.title" />
          <button class="pick" @click="choose(b)">
            <span>{{ b.title }}</span>
            <small>{{ b.chapterIds.length }} 章 · {{ b.count.toLocaleString() }} 字</small>
          </button>
          <InkIcon name="check" v-if="b.id === book.id" />
          <button :aria-label="'管理' + b.title" @click="showOptions(b)">
            <InkIcon name="dots-three" />
          </button>
        </div>
      </div>
      <div class="writing-actions" v-else-if="panel === 'options'">
        <template v-if="selected.kind === 'book'">
          <button @click="editName(false)"><InkIcon name="pencil-line" />修改书名</button>
          <button @click="router.push({ path: '/writing/relay', query: { book: selected.id } })">
            <InkIcon name="devices" />电脑接力
          </button>
          <button @click="exportData(selected.id)"><InkIcon name="download-simple" />导出全文 TXT</button>
        </template>
        <template v-else>
          <button @click="panel = 'collect'"><InkIcon name="book-open-text" />收为设定</button>
          <button v-if="books.length" @click="panel = 'file'"><InkIcon name="book-open" />归入作品</button>
        </template>
        <button class="danger" @click="remove">
          <InkIcon name="trash" />删除{{ selected.kind === 'book' ? '作品' : '速记' }}
        </button>
      </div>
      <div class="writing-actions" v-else-if="panel === 'file'">
        <button v-for="book in books" :key="book.id" @click="fileNote(book.id)" :disabled="busy">
          <InkIcon name="book-open" />{{ book.title
          }}<InkIcon name="check" v-if="selected.ideaBookId === book.id" />
        </button>
        <button v-if="selected.ideaBookId" @click="fileNote(null)" :disabled="busy">
          <InkIcon name="note-pencil" />改为独立速记
        </button>
      </div>
      <form class="stack" v-else @submit.prevent="submitName">
        <input
          v-model="title"
          :placeholder="panel === 'chapter' ? '章名' : '书名'"
          :aria-label="panel === 'chapter' ? '章名' : '书名'"
          maxlength="120"
          autocomplete="off"
        />
        <button class="action" :disabled="busy || !title.trim()">
          {{ panel === 'rename' ? '保存' : '开始写作' }}
        </button>
      </form>
      <p v-if="problem && panel" role="alert">{{ problem }}</p>
    </Sheet>
    <ImportManuscript ref="importer" @changed="imported" />
  </main>
</template>
<style scoped>
.writing-library {
  --writing-bar: calc(clamp(54px, 7.8svh, 68px) + var(--safe-top));
  padding: 0 var(--gutter);
}
.writing-library .bar {
  margin: 0 calc(-1 * var(--gutter));
  height: var(--writing-bar);
  padding: var(--safe-top) calc(var(--gutter) - 11px) 0 var(--gutter);
}
.writing-library.bound {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--dock-height));
  padding-bottom: 0;
}
.bound .writing-pages {
  flex: 1;
  position: relative;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  overflow-anchor: none;
  scrollbar-width: none;
  margin-inline: calc(-1 * var(--gutter));
  padding-inline: var(--gutter);
}
.writing-library .note-plus {
  position: fixed;
  z-index: 4;
  right: calc(max(0px, (100vw - var(--page)) / 2) + var(--gutter));
  bottom: calc(var(--dock-height) + 18px);
  width: 58px;
  height: 58px;
  border-radius: 50%;
  color: var(--surface-workbench);
  background: var(--text-primary);
  box-shadow: 0 6px 15px #0002, 0 1px 4px #0001;
  transition: scale var(--ink-press);
}
.note-plus svg { width: 30px; height: 30px; }
.note-plus:active { scale: .92; }
.writing-pages:has(.notes) { scroll-padding-bottom: 90px; }
.writing-library h1 {
  flex: 1;
  min-width: 0;
  font: 760 var(--title-size)/1.3 var(--book-type);
  letter-spacing: 0.02em;
}
.writing-library .bar,
.writing-library .line-tabs {
  flex: none;
}
.writing-library .bar button {
  min-width: 44px;
  min-height: 46px;
  padding: 0;
}
.bar svg {
  width: 22px;
  height: 22px;
}
.binding { width: 32px; margin-right: 8px; }
.bar .jot {
  gap: 5px;
  font-size: 14px;
  font-weight: 550;
  margin-inline: 6px 4px;
}
.jot svg {
  width: 18px;
  height: 18px;
}
.first-page {
  padding: clamp(26px, 13svh, 132px) 4px 32px;
}
.beginnings button {
  width: 100%;
  min-height: clamp(76px, 12svh, 108px);
  padding-inline: 0 5px;
  font: 720 clamp(23px, 6.2vw, 27px)/1.5 var(--book-type);
  letter-spacing: .04em;
  gap: 18px;
  border-bottom: 1px solid var(--hairline-soft);
}
.beginnings svg:first-child {
  width: 33px;
  height: 33px;
}
.beginnings svg:last-child {
  margin-left: auto;
  color: var(--text-secondary);
  transition: transform var(--ink-press);
}
.beginnings button:active svg:last-child { transform: translateX(3px); }
.imports {
  display: flex;
  justify-content: space-between;
  margin: 20px 3px 0;
  gap: 12px;
  color: var(--text-secondary);
  font-size: 14px;
}
.imports button {
  padding: 0;
  gap: 8px;
}
.imports svg {
  width: 19px;
  height: 19px;
}
@media (max-height: 520px) {
  .first-page { padding: 4px 0; }
  .beginnings button { min-height: 62px; }
  .imports {margin-top: 8px;}
}
.writing-library .line-tabs {
  gap: 4px;
}
.writing-library .line-tabs button {
  font-size: 14px;
  min-width: 44px;
  min-height: 46px;
  padding: 0;
}
.writing-library .line-tabs button[aria-pressed] {
  justify-content: start;
  margin-right: 10px;
  font-size: 17px;
}
.line-tabs button[aria-pressed]::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0.35em;
  width: 1.3em;
  height: 2px;
  background: var(--accent);
  transition: transform 200ms var(--ease-paper);
}
.line-tabs button[aria-pressed='false']::after {
  transform: scaleX(0);
}
.line-tabs .add {
  gap: 4px;
  color: var(--text-primary);
}
.add svg {
  width: 17px;
  height: 17px;
}
.writing-library .muted {
  margin-top: 24px;
}
</style>

<style>
@media (prefers-reduced-motion: no-preference) {
  html.pinix-jot::view-transition-old(root) {
    animation: none;
    mix-blend-mode: normal;
  }
  html.pinix-jot::view-transition-new(root) {
    mix-blend-mode: normal;
    animation: jot-open 380ms cubic-bezier(.34, .08, .24, 1) both;
  }
  @keyframes jot-open {
    from { clip-path: circle(29px at var(--jot-origin)); }
    to { clip-path: circle(120vmax at var(--jot-origin)); }
  }
}
</style>
