<script setup>
import ShelfButton from '../shell/ui/ShelfButton.vue'
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import InkIcon from '../shell/ui/InkIcon.vue'
import { PullRefresh } from 'vant'
import { data, me, preview, reacted, readLink, temporary, unread } from '../shell/runtime/scope'
import { visits } from '../shell/runtime/bookmarks'
import { fromProgress, latestPosition } from '../shell/runtime/positions'
import { menu, ui } from '../shell/runtime/navigation'
import { options, saveOptions } from '../shell/runtime/theme'
import { refresh } from '../shell/runtime/session'
import { signedIn } from '../shell/runtime/actions'
import { chapterLabel, lastRead, selection } from './public/readingChannels'
import BookCover from '../shell/ui/BookCover.vue'
import InkMenu from '../shell/ui/InkMenu.vue'

const DeviceShelf = defineAsyncComponent(() => import('./DeviceShelf.vue'))
const props = defineProps({ tab: String })
const router = useRouter()
const localShelf = ref(),
  onDevice = shallowRef([]),
  loaded = ref(false)
const query = ref(''),
  field = ref(),
  searching = ref(false),
  managing = ref(false)
const local = ref(false),
  loading = ref(false),
  limit = ref(24)
const viewingHistory = computed(() => !!temporary.value || props.tab === '浏览记录')
const list = computed(() => viewingHistory.value || managing.value || options.shelfList)
const browsing = computed(() => !viewingHistory.value && !searching.value && !managing.value)
const matches = (value) => value?.toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase())

function localBooks(rows) {
  onDevice.value = rows
  loaded.value = true
  if (!rows.length) local.value = false
}
function cloudBook(row, visit) {
  const read = lastRead(row)
  const recent = visit?.version === row.version && visit.time > read
  const time = recent ? visit.time : read
  const id = recent ? visit.chapter : read ? fromProgress(row) : row.source?.start || row.chapters[0].id
  const idx = row.chapters.findIndex((ch) => ch.id === id)
  const ch = row.chapters[idx]
  const pos = latestPosition(row)
  const ratio = pos?.chapter === id ? Math.round(pos.ratio * 100) : 0
  const progress = ratio > 0 && ratio < 100 ? ratio + '%' : ''
  const where = row.chapters.length === 1 ? '' : chapterLabel(row, ch, idx)
  const done = row.chapters.every((c) => c.read)
  const more = row.chapters.slice(idx + 1).filter((c) => !c.read).length
  const line = done && !progress ? '已读完' : where || progress
  return {
    row,
    time,
    to: readLink(row, id),
    image: row.thumbnail || row.cover || selection(row)?.image,
    line: time ? line : '',
    full: time ? [where, progress || (done ? '已读完' : '')].filter(Boolean).join(' · ') : '',
    unread: time && more ? more : 0,
  }
}
const shelf = computed(() => {
  const rows = []
  if (!temporary.value) {
    for (const row of onDevice.value) {
      if (viewingHistory.value && !row.opened) continue
      rows.push({
        row,
        time: row.opened || row.added,
        to: row.to,
        line: row.position?.offset > 0 ? row.location : '',
        full: row.position?.offset > 0 ? row.location : '',
      })
    }
  }
  if (!local.value) {
    const opened = visits()
    for (const row of data.value.feed) {
      if (!viewingHistory.value && !reacted('save', row.id)) continue
      const book = cloudBook(row, opened[row.id])
      if (!viewingHistory.value || book.time) rows.push(book)
    }
  }
  const titles = new Set()
  const duplicate = new Set()
  for (const { row } of rows) {
    if (titles.has(row.title)) duplicate.add(row.title)
    titles.add(row.title)
  }
  for (const entry of rows) entry.duplicate = duplicate.has(entry.row.title)
  rows.sort((a, b) =>
    !viewingHistory.value && options.shelfByTitle
      ? a.row.title.localeCompare(b.row.title, 'zh-CN', { numeric: true })
      : b.time - a.time,
  )
  return rows
})
const results = computed(() =>
  query.value
    ? shelf.value.filter(
        ({ row }) => matches(row.title) || matches(row.author) || (row.device && matches('本机')),
      )
    : shelf.value,
)
function toggle(key) {
  options[key] = !options[key]
  saveOptions()
}
function manage(row) {
  if (row.device) localShelf.value.manage(row)
  else menu(row)
}
function find() {
  searching.value = !searching.value
  if (searching.value) nextTick(() => field.value?.focus())
  else query.value = ''
}
async function reload() {
  try {
    await Promise.all([localShelf.value?.load(), refresh()])
  } finally {
    loading.value = false
  }
}
watch(
  () => props.tab,
  () => {
    managing.value = local.value = searching.value = false
    query.value = ''
  },
)
watch([local, query, () => props.tab, () => options.shelfByTitle], () => {
  limit.value = 24
  window.scrollTo(0, 0)
})
</script>
<template>
  <main class="shelf">
    <header class="bar">
      <nav v-if="!searching" class="shelf-tabs" aria-label="书架视图">
        <router-link v-if="!temporary" to="/shelf" :aria-current-value="viewingHistory ? 'false' : 'page'" :class="{ current: !viewingHistory }">书架</router-link>
        <router-link to="/shelf?tab=浏览记录" :aria-current-value="viewingHistory ? 'page' : 'false'" :class="{ current: viewingHistory }">浏览记录</router-link>
      </nav>
      <label v-else class="searchbox">
        <InkIcon name="magnifying-glass" /><input
          type="search"
          placeholder="书名、作者"
          :aria-label="viewingHistory ? '查找浏览记录' : '查找架上图书'"
          ref="field"
          v-model="query"
        />
      </label>
      <span class="spacer" v-if="!searching" />
      <button v-if="managing" @click="managing = false">完成</button>
      <template v-else>
        <button :aria-label="searching ? '结束搜索' : viewingHistory ? '搜索浏览记录' : '搜索书架'" @click="find">
          <InkIcon :name="searching ? 'x' : 'magnifying-glass'" />
        </button>
      </template>
      <InkMenu v-if="!searching && !managing" label="书架选项">
        <router-link to="/shelf?tab=合集"><InkIcon name="folder" />合集</router-link>
        <button v-if="!viewingHistory && onDevice.length" @click="local = !local">
          <InkIcon name="hard-drive" />仅本机<InkIcon name="check" class="checked" v-if="local" />
        </button>
        <template v-if="!viewingHistory">
          <hr />
          <button @click="toggle('shelfByTitle')">
            <InkIcon name="clock" v-if="options.shelfByTitle" /><InkIcon name="sort-ascending" v-else />
            {{ options.shelfByTitle ? '按最近阅读排序' : '按书名排序' }}
          </button>
          <button @click="toggle('shelfList')">
            <InkIcon name="squares-four" v-if="list" /><InkIcon name="list" v-else />{{ list ? '切换为网格' : '切换为列表' }}
          </button>
          <button v-if="shelf.length" @click="managing = true"><InkIcon name="list-checks" />管理书籍</button>
        </template>
        <hr />
        <button v-if="!preview" @click="me ? router.push('/profile/' + me.id) : signedIn()">
          <InkIcon name="user-circle" />{{ me?.name || '登录' }}
        </button>
        <button v-if="!preview" @click="signedIn() && router.push('/messages')">
          <InkIcon name="bell" />消息<span v-if="unread">({{ unread }})</span>
        </button>
        <router-link to="/settings"><InkIcon name="gear-six" />偏好与账号</router-link>
      </InkMenu>
    </header>
    <DeviceShelf v-if="!temporary" ref="localShelf" @items="localBooks" />
    <nav v-if="local || temporary || ui.problem" class="active">
      <button v-if="local" @click="local = false">仅本机<InkIcon name="x" /></button>
      <router-link v-if="temporary" to="/settings">临时阅读 · 返回日常书架</router-link>
      <button v-if="ui.problem && !local" @click="reload">社区未连接 · 重试</button>
    </nav>
    <PullRefresh
      v-model="loading"
      @refresh="reload"
      pulling-text="下拉刷新"
      loosing-text="松开刷新"
      loading-text="刷新中"
    >
      <section class="books" :class="{ list }" v-if="results.length || browsing" :aria-label="viewingHistory ? '浏览记录' : '架上图书'">
        <div
          class="shelf-item"
          v-for="{ row, to, image, line, full, unread: more, duplicate } in results.slice(0, limit)"
          :key="(row.device ? 'file' : 'story') + row.id"
        >
          <component
            :is="managing ? 'button' : 'router-link'"
            class="book"
            :to="managing ? undefined : to"
            @contextmenu.prevent="manage(row)"
            @click="managing && manage(row)"
          >
            <BookCover :compact="list" :source="image" :title="row.title" />
            <span class="caption">
              <strong>{{ row.title }}</strong>
              <small v-if="row.generatedBy">AI 创作</small>
              <small v-else-if="duplicate || managing || viewingHistory">{{ row.device ? '本机' : row.author }}</small>
              <small v-if="line" class="location"
                ><span>{{ list ? full : line }}</span>
                <i v-if="more" :aria-label="more + ' 章未读'">{{ list ? more + ' 章未读' : '' }}</i>
              </small>
            </span>
          </component>
          <ShelfButton v-if="viewingHistory && !row.device" :work="row" />
          <button v-else-if="list && !managing && !viewingHistory" :aria-label="'管理《' + row.title + '》'" @click="manage(row)">
            <InkIcon name="dots-three" />
          </button>
        </div>
        <button
          v-if="browsing"
          class="import"
          aria-label="导入本机书籍"
          :disabled="!localShelf"
          @click="localShelf.open()"
        >
          <span><InkIcon name="plus" /></span>导入
        </button>
      </section>
      <template v-else-if="(loaded || temporary) && (ui.ready || ui.problem || local || query)">
        <div v-if="query" class="empty">没有找到这本书</div>
        <div v-else-if="viewingHistory" class="empty">{{ temporary ? '这里仅显示本次读过的书' : '还没有浏览记录' }}</div>
      </template>
      <button v-if="limit < results.length" class="listing quiet" @click="limit += 24">
        更多书籍<InkIcon name="caret-down" />
      </button>
    </PullRefresh>
  </main>
</template>
<style scoped>
.shelf .bar {
  height: calc(64px + var(--safe-top));
  padding-inline: var(--gutter) calc(var(--gutter) - 11px);
}
.shelf-tabs {
  display: flex;
  align-items: baseline;
  gap: 18px;
  white-space: nowrap;
}
.shelf-tabs a {
  min-height: 44px;
  color: var(--text-secondary);
  font: 520 16px/44px var(--font-interface);
}
.shelf-tabs .current {
  color: var(--text-primary);
  font: 760 25px/44px var(--book-type);
}
.books .import {
  display: flex;
  flex-direction: column;
  align-self: start;
  padding: 0;
  gap: 9px;
  color: var(--text-secondary);
  font: 500 14px/1.5 var(--font-interface);
}
.import span {
  width: 100%;
  aspect-ratio: 5 / 7;
  display: grid;
  place-items: center;
  border-radius: 7px;
  border: 1px dashed color-mix(in srgb, currentColor 42%, transparent);
  background: color-mix(in srgb, currentColor 3%, transparent);
}
.import svg {
  width: 30px;
  height: 30px;
}
.import:active span {
  background: var(--accent-light);
}
.list .import {
  flex-direction: row;
  gap: 15px;
  justify-content: flex-start;
}
.list .import span {
  width: 58px;
}
.shelf .searchbox {
  min-width: 0;
  flex: 1;
}
.books {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px clamp(12px, 3.6vw, 18px);
  padding: 12px var(--gutter) 30px;
}
.shelf-item .book,
.caption {
  display: block;
  min-width: 0;
  text-align: left;
  padding: 0;
}
.caption {
  margin-top: 9px;
}
.caption strong {
  overflow-wrap: anywhere;
  display: -webkit-box;
  text-wrap: balance;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-weight: 560;
  font-size: clamp(13px, 3.34vw, 14px);
  line-height: 1.5;
}
/* When the picture is missing the paper jacket is already the visible title. */
.books:not(.list) .jacket:not(:has(img)) + .caption strong {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
}
.caption small {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.5;
}
.caption .location {
  display: flex;
  gap: 5px;
  align-items: center;
}
.location i {
  font-style: normal;
  flex-shrink: 0;
}
.books:not(.list) .location span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.books:not(.list) i {
  height: 6px;
  width: 6px;
  border-radius: 50%;
  background: var(--accent);
}
.books.list {
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.list .caption {
  margin: 0;
}
.list strong {
  display: block;
  font-size: 16px;
}
.list small {
  font-size: 13px;
}
.list .shelf-item {
  display: flex;
  align-items: center;
}
.list .shelf-item .book {
  flex: 1;
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  align-items: center;
  gap: 15px;
}
.list .shelf-item button:not(.book) {
  margin-right: -10px;
  color: var(--text-secondary);
}
.active {
  display: flex;
  padding: 0 var(--gutter);
  gap: 16px;
  flex-wrap: wrap;
}
.active :is(button, a) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 44px;
  font-size: 14px;
}
.active svg {
  width: 16px;
}
</style>
