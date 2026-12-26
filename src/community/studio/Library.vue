<script setup>
import { useAssistantBack } from '../shell/runtime/usePageViewport'
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { useWritingLibrary, useWritingPosition } from './useWritingLibrary'
import ChapterList from './editor/ChapterList.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import Cover from '../shell/ui/Cover.vue'
import { sampleArt } from '../../../community/sampleArt.mjs'
import { notice } from '../shell/runtime/navigation'
import { me } from '../shell/runtime/scope'
import { drafts as submissionDrafts } from './public/drafts'
import Sheet from '../shell/ui/Sheet.vue'
import { showInArchive } from '../world/public/worldChoice'
const CollectNote = defineAsyncComponent(() => import('./editor/CollectNote.vue'))
import ImportManuscript from './ImportManuscript.vue'
import { displayDate, locationFor, quickNote, nextChapterTitle } from './public/locations'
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
function changeTab(tab) {
  router.replace({ path: '/writing', query: { ...route.query, tab } })
}
function openChapter(chapter) {
  router.push({ path: locationFor(chapter), state: { resumeWriting: true } })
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
useWritingPosition(list, book, tab, loaded)
const sheetTitle = computed(
  () =>
    ({
      trial: tools.value?.title || '写作助手',
      draw: tools.value?.title || '图文助手',
      more: '写作选项',
      collect: tools.value?.title || '收为设定',
      choose: '切换作品',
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
  <main class="writing-library" :class="{ bound: book }">
    <header class="bar">
      <h1 v-if="book">
        <button
          class="book-name"
          aria-label="切换作品"
          :aria-description="book.title"
          @click="panel = 'choose'"
        >
          <span>{{ book.title }}</span
          ><InkIcon name="caret-down" />
        </button>
      </h1>
      <h1 v-else>写作</h1>
      <button v-if="book" class="jot" @click="router.push(quickNote())">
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
      <section v-if="!book" class="first-page">
        <div class="resume blank" :class="{ compact: !empty }">
          <Cover v-if="empty" :source="sampleArt.cover" />
          <div class="opening">
            <h2>随手记</h2>
            <button class="action" @click="router.push(quickNote())">
              <InkIcon name="note-pencil" />记一句
            </button>
          </div>
        </div>
        <div class="beginnings">
          <button @click="editName(true)">
            <InkIcon name="file-plus-duotone" />新建作品<InkIcon name="caret-right" />
          </button>
          <button @click="importer.file()">
            <InkIcon name="file-arrow-up-duotone" />导入书稿<InkIcon name="caret-right" />
          </button>
          <button v-if="empty" @click="router.push('/writing/relay')">
            <InkIcon name="devices" />从电脑接稿<InkIcon name="caret-right" />
          </button>
        </div>
      </section>
      <template v-if="!empty">
        <div class="line-tabs">
          <button v-if="book" :aria-pressed="tab === 'books'" @click="changeTab('books')">章节</button>
          <button :aria-pressed="tab === 'notes'" @click="changeTab('notes')">速记</button>
          <span class="spacer" />
          <button v-if="tab === 'books' && book" class="add" @click="createChapter">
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
              @open="openChapter"
            />
            <small v-if="artError" role="alert">{{ artError }}</small>
          </template>
          <template v-else>
            <div v-for="item in notes" :key="item.key" class="writing-item">
              <button class="pick" @click="router.push(locationFor(item))">
                <span class="note-text">{{
                  item.preview || item.title || (item.images.length ? '图片速记' : '未命名')
                }}</span>
                <small v-if="bookTitles.has(item.ideaBookId)">{{ bookTitles.get(item.ideaBookId) }}</small>
                <small v-if="item.images.length"
                  ><InkIcon name="images" /> {{ item.images.length }} 张参考图</small
                >
              </button>
              <small>{{ displayDate(item) }}</small>
              <button :aria-label="'管理' + (item.title || '速记')" @click="showOptions(item)">
                <InkIcon name="dots-three" />
              </button>
            </div>
            <p v-if="!notes.length" class="muted">速记会留在这里，写正文时可以直接插入。</p>
          </template>
        </div>
      </template>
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
        <button aria-label="上一级" @click="tools.back"><InkIcon name="caret-left" /></button>
      </template>
      <CreativeTools v-if="panel === 'trial' || panel === 'draw'" ref="tools" :start="panel" />
      <CollectNote
        v-else-if="panel === 'collect'"
        ref="tools"
        :note="selected"
        @back="panel = 'options'"
        @saved="(id, entryId) => showInArchive(router, id, entryId)"
      />
      <div class="writing-actions" v-else-if="panel === 'more'">
        <button v-if="latest" @click="openTool('world')"><InkIcon name="book-open-text" />本书设定</button>
        <button v-if="book" @click="showOptions(book)"><InkIcon name="book-open" />管理这本书</button>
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
  padding: 0 var(--gutter) 30px;
}
.writing-library .bar {
  margin: 0 calc(-1 * var(--gutter));
  height: calc(64px + var(--safe-top));
  padding: var(--safe-top) calc(var(--gutter) - 11px) 0 var(--gutter);
}
.writing-library.bound {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--dock-height));
  padding-bottom: 0;
}
.bound .writing-pages {
  position: relative;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
  padding-bottom: 24px;
}
.writing-library h1 {
  flex: 1;
  min-width: 0;
  font: 740 26px/1.35 var(--book-type);
}
.writing-library .bar,
.writing-library .line-tabs {
  flex: none;
}
.writing-library .bar button {
  min-width: 48px;
  min-height: 48px;
  padding: 0;
}
.bar svg {
  width: 22px;
  height: 22px;
}
.bar .book-name {
  max-width: 100%;
  justify-content: flex-start;
  gap: 8px;
}
.book-name span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 360px) {
  .writing-library h1 {
    font-size: 21px;
  }
  .bar .jot svg {
    display: none;
  }
}
.book-name svg {
  width: 14px;
  color: var(--text-secondary);
}
.bar .jot {
  gap: 5px;
  font-size: 14px;
  font-weight: 550;
  margin-inline: 12px 4px;
}
.jot svg {
  width: 18px;
  height: 18px;
}
.resume {
  position: relative;
  display: flex;
  align-items: center;
  padding: 32px 0 34px;
  isolation: isolate;
}
.resume img {
  position: absolute;
  right: calc(-1 * var(--gutter));
  top: 0;
  width: 68%;
  height: 100%;
  z-index: -1;
  object-fit: cover;
  mask-image:
    linear-gradient(90deg, transparent 2%, #0001 26%, #000a 59%, black 84%),
    linear-gradient(transparent, #000 16%, #000 77%, transparent);
  mask-composite: intersect;
}
.opening {
  min-width: 0;
  width: 100%;
}
.blank h2 {
  font: 770 clamp(30px, 9.6vw, 42px)/1.3 var(--book-type);
  letter-spacing: 0.045em;
}
.note-text {
  font: 480 17px/1.85 var(--prose);
  line-break: strict;
  text-spacing-trim: trim-start;
}
.resume .action {
  padding-inline: 21px;
  border-radius: 14px;
  font-weight: 560;
}
.blank svg {
  width: 19px;
  height: 19px;
}
.blank:has(img) {
  min-height: min(39svh, 90vw);
}
.blank img {
  width: 86%;
  object-position: 32% center;
}
.blank .action {
  margin-top: 24px;
}
.beginnings {
  margin-bottom: 24px;
  display: grid;
}
.beginnings button {
  justify-content: flex-start;
  gap: 14px;
  font-size: 16px;
  padding-inline: 0;
  min-height: 64px;
  border-bottom: 1px solid var(--hairline-soft);
}
.beginnings svg:first-child {
  width: 23px;
  height: 23px;
}
.beginnings svg:last-child {
  margin-left: auto;
  color: var(--text-secondary);
  width: 16px;
}
.compact .opening {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.compact .action {
  margin: 0;
}
.compact h2 {
  font-size: 23px;
}
.writing-library .line-tabs {
  gap: 21px;
}
.writing-library .line-tabs button {
  font-size: 15px;
  min-width: 48px;
  min-height: 48px;
  padding: 0;
}
.writing-library .line-tabs button:not(.add) {
  justify-content: start;
  font-size: 17px;
}
.line-tabs button[aria-pressed='true']::after {
  left: 0;
  width: 2em;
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
.writing-pages .writing-item:first-child {
  border-top: 0;
}
</style>
