<script setup>
import { useAssistantBack } from '../usePageViewport'
import { computed, defineAsyncComponent, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowRight,
  BookPlus,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  FileInput,
  Images,
  MonitorSmartphone,
  MessageSquareText,
  ImagePlus,
  NotebookPen,
  PenLine,
  Send,
  Trash2,
} from 'lucide-vue-next'
import { showConfirmDialog } from 'vant'
import { chapterKey, library } from '../../services/writing/privateLibrary'
import { notice, me } from '../state'
import { localDraftSummaries, readLocalDraft } from '../useDraft'
import Sheet from '../Sheet.vue'
import ImportManuscript from './ImportManuscript.vue'
import { displayDate, locationFor, quickNote, recent } from './locations'
import './writing.css'

useAssistantBack()
const CreativeTools = defineAsyncComponent(() => import('./CreativeTools.vue'))
const tools = ref()
const router = useRouter(),
  route = useRoute()
const heads = shallowRef([]),
  problem = ref(''),
  loaded = ref(false),
  busy = ref(false)
const panel = ref(''),
  selected = shallowRef(null),
  title = ref(''),
  importer = ref(null)
const drafts = computed(() => (me.value ? localDraftSummaries() : []))
const hasLegacy = 'writing_books' in localStorage || 'writing_notes' in localStorage
const notes = computed(() =>
  heads.value.filter((h) => h.kind === 'note').sort((a, b) => recent(b) - recent(a)),
)
const books = computed(() => {
  const chapters = new Map(heads.value.filter((h) => h.kind === 'chapter').map((h) => [h.key, h]))
  return heads.value
    .filter((h) => h.kind === 'book')
    .map((book) => {
      const rows = book.chapterIds.map((id) => chapters.get(chapterKey(book.id, id))).filter(Boolean)
      const last = rows.reduce((entry, c) => ((c.opened || 0) > (entry?.opened || 0) ? c : entry), rows[0])
      return { ...book, last, count: rows.reduce((sum, c) => sum + c.count, 0) }
    })
    .sort((a, b) => recent(b.last || b) - recent(a.last || a))
})
const latest = computed(() => books.value[0]?.last)
const bookTitles = computed(() => new Map(books.value.map((book) => [book.id, book.title])))
const tab = computed(() =>
  route.query.tab === 'notes' || (!route.query.tab && !books.value.length && notes.value.length)
    ? 'notes'
    : 'books',
)
const current = computed(() => (tab.value === 'notes' ? notes.value : books.value))
const empty = computed(() => !heads.value.length)
const sheetTitle = computed(
  () =>
    ({
      trial: tools.value?.title || '写作助手',
      draw: tools.value?.title || '图文助手',
      more: '本机写作',
      create: '新建作品',
      rename: '修改书名',
      file: '归入作品',
      options: selected.value?.title || '速记',
    })[panel.value],
)

async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await action()
  } catch (e) {
    if ('committed' in e) {
      panel.value = ''
      heads.value = await library.list()
    }
    problem.value = e.message
  } finally {
    busy.value = false
  }
}
function refresh() {
  return run(async () => {
    heads.value = await library.list()
    loaded.value = true
    await library.flush()
  })
}
onMounted(refresh)
// Consume the shortcut once. A normal reopen still goes to the writing library.
watch(
  () => route.query.tool,
  (tool) => {
    if (tool !== 'assistant' && tool !== 'draw') return
    if (!panel.value) panel.value = tool === 'assistant' ? 'trial' : 'draw'
    const query = { ...route.query }
    delete query.tool
    void router.replace({ query })
  },
  { immediate: true },
)
function showOptions(item) {
  selected.value = item
  panel.value = 'options'
}
function fileNote(bookId) {
  run(async () => {
    await library.fileNote(selected.value, bookId)
    heads.value = await library.list()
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
    if (panel.value === 'create') {
      const first = await library.createBook(title.value)
      await router.push({ path: locationFor(first), query: { new: '1' } })
    } else {
      await library.rename(selected.value.id, title.value)
      heads.value = await library.list()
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
  run(async () => {
    await library.remove(item)
    heads.value = await library.list()
  })
}
function exportData(bookId) {
  panel.value = ''
  run(async () => {
    const service = await import('../../services/writing/privateArchive')
    if (bookId) await service.exportBook(bookId)
    else await service.exportLibrary()
  })
}
function importDraft(id) {
  const draft = readLocalDraft(id)
  if (!draft) return notice('原账号没有这份待传修改。')
  panel.value = ''
  importer.value.submission(draft)
}
</script>

<template>
  <main class="writing-library" :class="{ onboarding: empty && loaded }">
    <header class="bar">
      <h1>写作</h1>
      <div class="spacer"></div>
      <button class="creative" @click="panel = 'trial'"><MessageSquareText />助手</button>
      <button class="creative" @click="panel = 'draw'"><ImagePlus />试画</button>
      <button v-if="loaded && !empty" aria-label="导入书稿或备份" @click="importer.file()">
        <FileInput />
      </button>
      <button aria-label="写作选项" @click="panel = 'more'"><Ellipsis /></button>
    </header>
    <div v-if="problem && !panel" class="writing-error">
      <span role="alert">{{ problem }}</span
      ><button @click="refresh">重试</button>
    </div>
    <template v-if="loaded">
      <section v-if="empty" class="first-page">
        <button class="first-line" @click="router.push(quickNote())"><span>写第一句</span><PenLine /></button>
        <div class="row">
          <button class="action" @click="editName(true)"><BookPlus />新建作品</button>
          <button class="subtle" @click="importer.file()"><FileInput />导入书稿</button>
        </div>
      </section>
      <template v-else>
        <button v-if="latest" class="continue" @click="router.push(locationFor(latest))">
          <span class="meta"
            ><span>继续写</span><span class="book-name">{{ books[0].title }}</span
            ><ArrowRight
          /></span>
          <strong>{{ latest.title || '未命名章节' }}</strong>
          <span v-if="latest.preview" class="preview">{{ latest.preview }}</span>
        </button>
        <button class="capture" @click="router.push(quickNote())"><PenLine />速记一句</button>
        <div class="row categories">
          <button :aria-pressed="tab === 'books'" @click="router.replace('/writing?tab=books')">作品</button>
          <button :aria-pressed="tab === 'notes'" @click="router.replace('/writing?tab=notes')">速记</button>
          <span class="spacer"></span>
          <button class="link" @click="editName(true)"><BookPlus />新建作品</button>
        </div>
        <div v-for="item in current" :key="item.key" class="writing-item">
          <button
            class="pick"
            :disabled="item.kind === 'book' && !item.last"
            @click="router.push(locationFor(item.last || item))"
          >
            <span>{{ item.title || (item.images.length ? '图片速记' : '未命名') }}</span>
            <small v-if="item.kind === 'book'"
              >{{ item.chapterIds.length }} 章 · {{ item.count.toLocaleString() }} 字</small
            >
            <small v-else-if="bookTitles.has(item.ideaBookId)">{{ bookTitles.get(item.ideaBookId) }}</small>
            <small v-if="item.images.length"><Images /> {{ item.images.length }} 张参考图</small>
          </button>
          <small>{{ displayDate(item.last || item) }}</small>
          <button :aria-label="'管理' + (item.title || '速记')" @click="showOptions(item)">
            <Ellipsis />
          </button>
        </div>
        <p class="muted no-entries" v-if="!current.length">
          {{ tab === 'notes' ? '速记会留在这里，写正文时可以直接插入。' : '新建一本作品，把速记写成故事。' }}
        </p>
      </template>
      <button class="quiet local-status" @click="panel = 'more'">备份、恢复与电脑接力<ChevronRight /></button>
    </template>
    <p v-else-if="!problem" class="muted">正在打开本机稿件…</p>
    <Sheet
      :title="sheetTitle"
      :show="!!panel"
      :full="panel === 'trial' || panel === 'draw'"
      :go-back="tools?.back"
      @close="panel = ''"
    >
      <template v-if="tools?.back" #leading>
        <button aria-label="上一级" @click="tools.back"><ChevronLeft /></button>
      </template>
      <CreativeTools v-if="panel === 'trial' || panel === 'draw'" ref="tools" :start="panel" />
      <div class="writing-actions" v-else-if="panel === 'more'">
        <button @click="router.push('/writing/relay')"><MonitorSmartphone />电脑接力</button>
        <button @click="openImport('file')"><FileInput />导入书稿或备份</button>
        <button :disabled="empty || busy" @click="exportData()"><Download />备份私稿和参考图</button>
        <button v-if="hasLegacy" @click="openImport('legacy')"><NotebookPen />导入旧版本机作品</button>
        <button v-for="d in drafts" :key="d.id" @click="importDraft(d.id)">
          <NotebookPen />复制待传草稿「{{ d.title || '未命名' }}」
        </button>
        <button @click="router.push('/shelf?tab=草稿')"><Send />社区投稿与草稿</button>
        <small>私稿默认只存本机。卸载或清除数据前，请先把备份保存到应用外。</small>
      </div>
      <div class="writing-actions" v-else-if="panel === 'options'">
        <template v-if="selected.kind === 'book'">
          <button @click="editName(false)"><PenLine />修改书名</button>
          <button @click="router.push({ path: '/writing/relay', query: { book: selected.id } })">
            <MonitorSmartphone />电脑接力
          </button>
          <button @click="exportData(selected.id)"><Download />导出全文 TXT</button>
        </template>
        <button v-else-if="books.length" @click="panel = 'file'"><BookOpen />归入作品</button>
        <button class="danger" @click="remove">
          <Trash2 />删除{{ selected.kind === 'book' ? '作品' : '速记' }}
        </button>
      </div>
      <div class="writing-actions" v-else-if="panel === 'file'">
        <button v-for="book in books" :key="book.id" @click="fileNote(book.id)" :disabled="busy">
          <BookOpen />{{ book.title }}<Check v-if="selected.ideaBookId === book.id" />
        </button>
        <button v-if="selected.ideaBookId" @click="fileNote(null)" :disabled="busy">
          <NotebookPen />改为独立速记
        </button>
      </div>
      <form class="stack" v-else @submit.prevent="submitName">
        <input v-model="title" placeholder="书名" aria-label="书名" maxlength="120" autocomplete="off" />
        <button class="action" :disabled="busy || !title.trim()">
          {{ panel === 'create' ? '开始写作' : '保存' }}
        </button>
      </form>
      <p v-if="problem && panel" role="alert">{{ problem }}</p>
    </Sheet>
    <ImportManuscript ref="importer" @changed="imported" />
  </main>
</template>
<style scoped>
.writing-library {
  padding: 0 var(--gutter) 20px;
}
.writing-library .bar {
  padding-inline: 0;
  margin-right: -10px;
}
.writing-library .creative {
  color: var(--text-primary);
  font-size: 15px;
  gap: 5px;
  padding-inline: 8px;
  white-space: nowrap;
}
.writing-library .creative svg {
  width: 18px;
}
.onboarding {
  min-height: calc(100dvh - var(--dock-height));
  display: flex;
  flex-direction: column;
}
.first-page {
  padding: clamp(25px, 17dvh, 170px) 0 24px;
}
.writing-library.onboarding .local-status {
  margin-top: auto;
}
.first-line {
  width: 100%;
  justify-content: space-between;
  align-items: center;
  font: 500 26px/1.6 var(--font-body);
  padding: 0 0 18px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
}
.first-line svg {
  color: var(--text-secondary);
}
.first-page .row button {
  flex: 1;
}
.continue {
  display: flex;
  width: 100%;
  padding: 18px 0 20px;
  flex-direction: column;
  gap: 5px;
  align-items: stretch;
  text-align: left;
}
.continue .meta {
  color: var(--accent);
  margin-bottom: 6px;
  flex-wrap: nowrap;
  gap: 10px;
}
.continue .meta > span:first-child {
  flex-shrink: 0;
}
.continue .book-name {
  flex: 1;
  font-size: 13px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.continue strong {
  font-size: 23px;
  line-height: 1.4;
  font-weight: 620;
}
.preview {
  font: 17px/1.8 var(--font-body);
  margin-top: 8px;
}
.preview,
.continue strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.writing-library .capture {
  width: 100%;
  justify-content: flex-start;
  color: var(--text-secondary);
  padding: 0 14px;
  height: 48px;
  background: var(--surface-workbench-input);
  border-radius: var(--control-radius);
  gap: 10px;
}
.categories {
  margin: 22px 0 4px;
  gap: 15px;
}
.categories button {
  color: var(--text-secondary);
  padding: 0;
}
.categories button[aria-pressed='true'] {
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 620;
}
.categories .link {
  font-size: 14px;
  color: var(--accent);
}
.writing-library .local-status {
  display: flex;
  margin: 24px auto 0;
  font-size: 13px;
  gap: 2px;
}
.local-status svg,
.categories svg {
  width: 17px;
}
.no-entries {
  padding-block: 14px;
}
</style>
