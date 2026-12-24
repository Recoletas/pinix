<script setup>
import { useAssistantBack } from '../usePageViewport'
import { computed, defineAsyncComponent, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { useChapterArt } from './useChapterArt'
import LastLine from './LastLine.vue'
import InkIcon from '../InkIcon.vue'
import Cover from '../Cover.vue'
import { sampleArt } from '../../../community/sampleArt.mjs'
import { chapterKey, library } from '../../services/writing/privateLibrary'
import { notice, me } from '../state'
import { localDraftSummaries, readLocalDraft } from '../useDraft'
import Sheet from '../Sheet.vue'
import { showInArchive } from '../worldChoice'
const CollectNote = defineAsyncComponent(() => import('./CollectNote.vue'))
import ImportManuscript from './ImportManuscript.vue'
import { chapterLabel, displayDate, locationFor, quickNote, recent, nextChapterTitle } from './locations'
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
    .filter((h) => h.kind === 'book' && h.chapterIds.length)
    .map((book) => {
      const rows = book.chapterIds.map((id) => chapters.get(chapterKey(book.id, id))).filter(Boolean)
      const last = rows.reduce((entry, c) => ((c.opened || 0) > (entry?.opened || 0) ? c : entry), rows[0])
      return { ...book, rows, last, count: rows.reduce((sum, c) => sum + c.count, 0) }
    })
    .sort((a, b) => recent(b.last || b) - recent(a.last || a))
})
const book = computed(() => books.value.find((b) => b.id === route.query.book) || books.value[0])
const contents = computed(() => book.value?.rows.map((item,i) => ({ item, ...chapterLabel(item.title, i+1) })))
const latest = computed(() => book.value?.last)
const latestRow = shallowRef()
const stopped = computed(() => {
  const row = latestRow.value
  if (!row) return ''
  const { content } = row.value
  const end = row.cursor?.start ?? 0
  const before = content.slice(Math.max(0, end - 160), end).trim()
  const paragraph = before ? before.split('\n').at(-1) : content.trimStart().slice(0, 160).split('\n', 1)[0]
  const sentences = paragraph.split(/(?<=[。？！][”’」』]?)(?![。？！’”」』])/u)
  return (before ? sentences.at(-1) : sentences[0]).trim()
})
watch(latest, async (item, _, cleanup) => {
  latestRow.value = null
  if (!item) return
  let active = true
  cleanup(() => { active = false })
  try {
    const row = await library.read(item.key)
    if (active) latestRow.value = row
  } catch (e) {
    if (active) problem.value = e.message
  }
})
const picture = computed(() =>
  latest.value?.images.length ? latestRow.value : book.value?.rows.find((c) => c.images.length),
)
const { images: art, error: artError } = useChapterArt(picture)
function choose(next) {
  panel.value = ''
  router.replace({ path: '/writing', query: { book: next.id } })
}
function changeTab(tab) {
  router.replace({ path: '/writing', query: { ...route.query, tab } })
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
const bookTitles = computed(() => new Map(books.value.map((book) => [book.id, book.title])))
const tab = computed(() =>
  route.query.tab === 'notes' || !books.value.length
    ? 'notes'
    : 'books',
)
const empty = computed(() => !books.value.length && !notes.value.length)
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
    if (panel.value === 'chapter') {
      const next = await library.append(book.value.id, title.value.trim())
      await router.push({ path: locationFor(next), query: { new: '1' } })
    } else if (panel.value === 'create') {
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
  <main class="writing-library">
    <header class="bar">
      <h1>写作</h1>
      <span class="spacer" />
      <button aria-label="助手" @click="openTool('assistant')"><InkIcon name="chat-text" /></button>
      <button v-if="book" aria-label="新建作品" @click="editName(true)"><InkIcon name="plus" /></button>
      <button aria-label="写作选项" @click="panel = 'more'"><InkIcon name="dots-three" /></button>
    </header>
    <div v-if="problem && !panel" class="writing-error">
      <span role="alert">{{ problem }}</span
      ><button @click="refresh">重试</button>
    </div>
    <template v-if="loaded">
      <section v-if="book" class="resume" :class="{ pictured: art.length }">
        <div class="opening">
          <button class="book-name" aria-label="切换作品" @click="panel = 'choose'">
            <strong>{{ book.title }}</strong><InkIcon name="caret-down" />
          </button>
          <small v-if="latest" class="chapter-at">{{ latest.title }}</small>
          <LastLine v-if="stopped" :text="stopped" />
          <div class="resume-tools">
            <button
              class="action continue"
              @click="latest ? router.push(locationFor(latest)) : createChapter()"
            >
              <InkIcon name="pencil-line" />{{ latest ? '继续写' : '写第一章' }}
            </button>
            <button @click="router.push(quickNote())">
              <InkIcon name="note-pencil" />记一句
            </button>
          </div>
        </div>
        <img v-if="art.length" :src="art[0]" alt="" @error="artError = '参考图无法显示'" />
      </section>
      <section v-else class="first-page">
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
      <small v-if="artError" role="alert">{{ artError }}</small>
      <template v-if="!empty">
        <div class="line-tabs">
          <button v-if="book" :aria-pressed="tab === 'books'" @click="changeTab('books')">章节</button>
          <button :aria-pressed="tab === 'notes'" @click="changeTab('notes')">速记</button>
          <span class="spacer" />
          <button v-if="tab === 'books' && book" class="add" @click="createChapter"><InkIcon name="plus" />新章节</button>
        </div>
        <template v-if="tab === 'books' && book">
          <ol class="chapters">
            <li v-for="{item, ordinal, name} in contents" :key="item.key">
              <button
                :aria-current="latest?.key === item.key ? 'location' : undefined"
                :aria-label="item.title"
                @click="router.push(locationFor(item))"
              >
                <span v-if="ordinal" class="ordinal">{{ ordinal }}</span>
                <span class="chapter-name">
                  <strong>{{ name }}</strong>
                  <small v-if="item.opening && (item.key !== latest?.key || (stopped && !item.opening.includes(stopped) && !stopped.includes(item.opening)))">{{ item.opening }}</small>
                </span>
                <small v-if="latest?.key === item.key">{{ item.count.toLocaleString() }} 字</small>
              </button>
            </li>
          </ol>
        </template>
        <template v-else>
          <div v-for="item in notes" :key="item.key" class="writing-item">
            <button class="pick" @click="router.push(locationFor(item))">
              <span class="note-text">{{ item.preview || item.title || (item.images.length ? '图片速记' : '未命名') }}</span>
              <small v-if="bookTitles.has(item.ideaBookId)">{{ bookTitles.get(item.ideaBookId) }}</small>
              <small v-if="item.images.length"><InkIcon name="images" /> {{ item.images.length }} 张参考图</small>
            </button>
            <small>{{ displayDate(item) }}</small>
            <button :aria-label="'管理' + (item.title || '速记')" @click="showOptions(item)">
              <InkIcon name="dots-three" />
            </button>
          </div>
          <p v-if="!notes.length" class="muted">速记会留在这里，写正文时可以直接插入。</p>
        </template>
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
      <CollectNote v-else-if="panel === 'collect'" ref="tools" :note="selected"
        @back="panel = 'options'" @saved="(id, entryId) => showInArchive(router, id, entryId)" />
      <div class="writing-actions" v-else-if="panel === 'more'">
        <button v-if="latest" @click="openTool('world')"><InkIcon name="book-open-text" />本书设定</button>
        <button v-if="book" @click="showOptions(book)"><InkIcon name="book-open" />管理这本书</button>
        <button @click="openTool('draw')"><InkIcon name="image-square" />试画</button>
        <button @click="router.push('/writing/relay')"><InkIcon name="devices" />电脑接力</button>
        <button @click="openImport('file')"><InkIcon name="file-arrow-up" />导入书稿或备份</button>
        <button :disabled="!heads.length || busy" @click="exportData()"><InkIcon name="download-simple" />备份私稿和参考图</button>
        <button v-if="hasLegacy" @click="openImport('legacy')"><InkIcon name="note-pencil" />导入旧版本机作品</button>
        <button v-for="d in drafts" :key="d.id" @click="importDraft(d.id)">
          <InkIcon name="note-pencil" />复制待传草稿「{{ d.title || '未命名' }}」
        </button>
        <button @click="router.push('/shelf?tab=草稿')"><InkIcon name="paper-plane-right" />社区投稿与草稿</button>
        <button @click="router.push('/shelf?tab=创作')"><InkIcon name="book-open" />已发布作品</button>
        <button @click="router.push('/settings')"><InkIcon name="gear-six" />偏好与账号</button>
        <small>私稿默认只存本机。卸载或清除数据前，请先把备份保存到应用外。</small>
      </div>
      <div v-else-if="panel === 'choose'">
        <div class="writing-item" v-for="b in books" :key="b.key">
          <button class="pick" @click="choose(b)">
            <span>{{ b.title }}</span>
            <small>{{ b.chapterIds.length }} 章 · {{ b.count.toLocaleString() }} 字</small>
          </button>
          <InkIcon name="check" v-if="b.id === book.id" />
          <button :aria-label="'管理' + b.title" @click="showOptions(b)"><InkIcon name="dots-three" /></button>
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
          <InkIcon name="book-open" />{{ book.title }}<InkIcon name="check" v-if="selected.ideaBookId === book.id" />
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
.writing-library h1 {
  font: 680 21px/1.35 var(--font-interface);
}
.writing-library .bar button {
  min-width: 48px;
  min-height: 48px;
}
.bar svg {
  width: 23px;
  height: 23px;
}
.resume {
  position: relative;
  display: flex;
  align-items: center;
  padding: 32px 0 34px;
  isolation: isolate;
}
.resume:not(.blank) {
  border-bottom: 1px solid var(--hairline-soft);
  margin-bottom: 15px;
}
.resume:has(img) {
  min-height: clamp(228px, 64vw, 306px);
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
.pictured .opening {
  width: 66%;
}
.resume .book-name,
.blank h2 {
  font: 770 clamp(30px, 9.6vw, 42px)/1.3 var(--book-type);
  max-width: 100%;
  text-align: left;
  padding: 0;
  letter-spacing: 0.045em;
}
.pictured :is(.book-name, .resume-tools button:not(.action), small, p) {
  text-shadow:
    0 0 6px var(--surface-workbench),
    0 0 12px var(--surface-workbench);
}
.book-name strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: inherit;
}
.book-name svg {
  width: 15px;
  margin: 3px 0 0 4px;
  color: var(--text-secondary);
}
.chapter-at {
  margin-top: 8px;
  font-size: 13px;
  letter-spacing: .045em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.resume p,
.note-text {
  font: 480 17px/1.85 var(--prose);
  line-break: strict;
  text-spacing-trim: trim-start;
}
.resume p {
  margin-top: 16px;
  max-width: 29em;
}
.pictured p {
  max-width: 88%;
}
.resume-tools {
  display: flex;
  align-items: center;
  gap: clamp(16px, 6.5vw, 26px);
  margin-top: 23px;
}
.resume-tools button {
  font-size: 14px;
  font-weight: 560;
  padding-inline: 0;
  white-space: nowrap;
  min-height: 48px;
}
.resume .action {
  padding-inline: 21px;
  border-radius: 14px;
  font-weight: 560;
}
.resume-tools svg,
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
  gap: clamp(8px, 6.6vw, 30px);
  border-bottom: 0;
}
.writing-library .line-tabs button {
  padding-inline: 0;
  font-size: 16px;
  min-height: 48px;
}
.writing-library .line-tabs button:not(.add) {
  font: 560 20px/1.45 var(--book-type);
  color: var(--text-secondary);
}
.writing-library .line-tabs button[aria-pressed='true'] {
  font-weight: 750;
  color: var(--text-primary);
}
.line-tabs button[aria-pressed='true']::after {
  left: calc(50% - 8px);
  width: 16px;
  bottom: 3px;
}
.line-tabs .add {
  font-size: 14px;
  color: var(--text-primary);
  gap: 4px;
  font-weight: 520;
  padding: 0;
}
.add svg {
  width: 17px;
  height: 17px;
}
.chapters {
  list-style: none;
  margin: 9px 0 0;
  padding: 0;
}
.chapters button {
  width: 100%;
  padding: 0;
  text-align: left;
  gap: 12px;
  font-variant-numeric: tabular-nums;
  align-items: baseline;
}
.chapter-name {
  flex: 1;
  min-width: 0;
  padding: 13px 0;
}
.chapter-name strong,
.chapter-name small {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chapters li + li {
  border-top: 1px solid var(--hairline-soft);
}
.chapters strong {
  display: block;
  font-weight: 510;
  font-size: 16px;
}
.chapter-name small {
  margin-top: 4px;
}
.chapters button > small {
  font-size: 12px;
}
.chapters .ordinal {
  font: 500 21px/1.32 var(--book-type);
  color: var(--text-secondary);
  min-width: 32px;
  text-align: left;
}
.chapters [aria-current] strong {
  font-weight: 680;
}
.chapters [aria-current] .ordinal {
  color: var(--text-primary);
  font-weight: 650;
}
.writing-library .muted {
  margin-top: 24px;
}
@media (max-width: 355px) {
  .pictured .opening {
    width: 72%;
  }
  .pictured p {
    max-width: 78%;
  }
  .resume .action {
    padding-inline: 13px;
  }
  .resume-tools {
    gap: 15px;
  }
  .writing-library .line-tabs {
    gap: 16px;
  }
}
</style>
