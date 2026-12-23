<script setup>
import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Ellipsis, Check, Search, X, SlidersHorizontal, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'
import { PullRefresh, showConfirmDialog } from 'vant'
import {
  data,
  me,
  refresh,
  ui,
  write,
  reacted,
  readLink,
  following,
  follow,
  signedIn,
  fromProgress,
  latestPosition,
  send,
  temporary,
} from './state'
import { localDraftSummaries, removeLocalDraft } from './useDraft'
import Feature from './Feature.vue'
import { lastRead } from './readingChannels'
import { isCentral } from '../../community/discovery.mjs'
import Cover from './Cover.vue'
import FandomDirectory from './FandomDirectory.vue'
import { directory, circleTerms, inCircles } from './fandomDirectory'
import { matchesFandom } from '../../community/fandoms.mjs'
import { kinds, tagList } from '../../community/content.mjs'
const route = useRoute(),
  router = useRouter()
const shelf = route.path === '/shelf',
  search = route.path === '/search',
  profile = route.params.user
const DeviceShelf = defineAsyncComponent(() => import('./reading/DeviceShelf.vue'))
const localShelf = ref(), onDevice = shallowRef([]), deviceOnly = ref(false)
const groups = shelf
  ? ['在读', '收藏', '合集', '创作', '草稿']
  : profile
    ? ['作品', '参与的世界', '合集']
    : []
const tab = computed(() => (groups.includes(route.query.tab) ? route.query.tab : groups[0]))
const loading = ref(false),
  expanded = ref(route.query.expanded === '1')
const limit = ref(12)
const readCriteria = (q) => ({
  kind: typeof q.kind === 'string' ? q.kind : '',
  world: typeof q.world === 'string' ? q.world : '',
  author: typeof q.author === 'string' ? q.author : '',
  tags: typeof q.tags === 'string' ? q.tags : '',
  except: typeof q.except === 'string' ? q.except : '',
  person: typeof q.person === 'string' ? q.person : '',
  minimum: typeof q.minimum === 'string' ? q.minimum : '',
  complete: q.complete === '1',
  human: q.human === '1',
})
const criteria = ref(search ? readCriteria(route.query) : readCriteria({}))
if (search && typeof route.query.q === 'string') ui.search = route.query.q
function syncQuery() {
  if (!search) return
  const q = criteria.value
  const nextQuery = {}
  if (ui.search) nextQuery.q = ui.search
  if (q.kind) nextQuery.kind = q.kind
  if (q.world) nextQuery.world = q.world
  if (q.author) nextQuery.author = q.author
  if (q.tags) nextQuery.tags = q.tags
  if (q.except) nextQuery.except = q.except
  if (q.person) nextQuery.person = q.person
  if (q.minimum) nextQuery.minimum = String(q.minimum)
  if (q.complete) nextQuery.complete = '1'
  if (q.human) nextQuery.human = '1'
  if (expanded.value) nextQuery.expanded = '1'
  if (JSON.stringify(nextQuery) !== JSON.stringify(route.query)) {
    void router.replace({ path: route.path, query: nextQuery })
  }
}
watch([() => ui.search, criteria, expanded], syncQuery, { deep: true })
const all = computed(() => data.value.feed)
const author = computed(
  () =>
    all.value.find((row) => row.authorId === profile)?.author ||
    data.value.people?.find((p) => p.id === profile)?.name,
)
const worlds = computed(() => all.value.filter((row) => row.kind === 'world'))
const searchCircles = computed(() => (search ? circleTerms(ui.search) : []))
const hasMatchingCircle = computed(
  () =>
    search &&
    ui.search &&
    !expanded.value &&
    (searchCircles.value.length > 1 || directory.value.some((c) => matchesFandom(c.name, ui.search))),
)
const allLists = computed(() =>
  data.value.lists.filter((l) =>
    profile ? l.owner === profile : l.owner === me.value?.id || following('list', l.id),
  ),
)
const selectedList = computed(() => data.value.lists.find((l) => l.id === route.query.list))
const match = (row, q) => row?.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())
const focus = computed(() => criteria.value.world || '')
const people = computed(() =>
  Object.entries(data.value.worlds)
    .filter(([id]) => !focus.value || id === focus.value)
    .flatMap(([id, w]) =>
      w.objects.filter((o) => o.kind === 'person').map((o) => ({ ...o, ref: id + ':' + o.id })),
    ),
)
function matches(row) {
  const q = criteria.value
  const names = (row.cast || []).flatMap((p) => [p.name, ...p.aliases])
  names.push(...(row.entities || []).filter(isCentral).map((e) => e.name))
  return (
    (searchCircles.value.length > 1
      ? inCircles(row, searchCircles.value)
      : match(
          [row.title, row.author, row.worldTitle, row.excerpt, ...names, ...row.tags].join(' '),
          ui.search,
        ) || row.fandoms?.some((name) => matchesFandom(name, ui.search))) &&
    (!q.kind || row.kind === q.kind) &&
    (!q.world || row.world === q.world) &&
    (!q.person ||
      (row.characters.includes(q.person.slice(q.person.indexOf(':') + 1)) &&
        q.person.startsWith(row.world + ':'))) &&
    (!q.author || match(row.author, q.author)) &&
    tagList(q.tags).every((tag) => row.tags.includes(tag)) &&
    !tagList(q.except).some((tag) => row.tags.includes(tag)) &&
    (!q.minimum || row.words >= Number(q.minimum)) &&
    (!q.complete || row.complete) &&
    (!q.human || row.ai !== 'generated')
  )
}
function shelfStatus(row) {
  const chId = fromProgress(row)
  const idx = row.chapters.findIndex((c) => c.id === chId)
  const ch = row.chapters[idx]
  const pos = latestPosition(row)
  const unreadChapters = row.chapters.filter((c) => !c.read).length
  const pct =
    pos?.chapter === chId && typeof pos.ratio === 'number' && pos.ratio > 0 ? Math.round(pos.ratio * 100) : 0
  const location =
    (ch?.title && /^第[^章]{1,12}章/u.test(ch.title)
      ? ch.title
      : '第 ' + (idx + 1) + ' 章' + (ch?.title && ch.title !== row.title ? ' · ' + ch.title : '')) +
    (pct > 0 && pct < 99 ? ' · ' + pct + '%' : '')
  const snippet = pos?.chapter === chId && pos.snippet ? pos.snippet : ''
  return { chId, location, unreadChapters, snippet }
}
const allDrafts = computed(() => {
  const map = new Map((data.value.drafts || []).map((d) => [d.id, d]))
  for (const local of localDraftSummaries()) {
    const existing = map.get(local.id)
    if (!existing || local.dirty) {
      map.set(local.id, { ...(existing || {}), ...local })
    }
  }
  return [...map.values()].sort((a, b) => Number(b.date || 0) - Number(a.date || 0))
})
const results = computed(() => {
  if (selectedList.value) return all.value.filter((w) => selectedList.value.works.includes(w.id))
  if (profile) {
    const works = all.value.filter((w) => w.authorId === profile)
    if (tab.value === '参与的世界')
      return worlds.value.filter((w) => works.some((item) => item.world === w.id))
    return works
  }
  if (search) return all.value.filter(matches)
  if (tab.value === '创作') return all.value.filter((w) => w.authorId === me.value?.id)
  if (tab.value === '收藏') return all.value.filter((w) => reacted('save', w.id))
  const time = item => item.device ? item.opened || item.added : lastRead(item)
  const cloud = deviceOnly.value ? [] : all.value.filter(lastRead)
  return [...onDevice.value, ...cloud].sort((a, b) => time(b) - time(a))
})
async function reload() {
  try {
    await Promise.all([refresh(), localShelf.value?.load()])
  } finally {
    loading.value = false
  }
}
watch(
  [tab, () => ui.search, criteria, deviceOnly],
  () => {
    limit.value = 12
  },
  { deep: true },
)
function change(label) {
  if (label === tab.value) return
  router.replace({ path: route.path, query: { ...route.query, tab: label } })
  window.scrollTo({ top: 0, behavior: 'instant' })
}
async function removeDraft(draft) {
  const confirmed = await showConfirmDialog({
    title: '删除草稿',
    message: '删除《' + (draft.title || '未命名') + '》的草稿？已发布的版本会保留。',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  }).then(
    () => true,
    () => false,
  )
  if (!confirmed) return
  if (draft.localOnly) {
    removeLocalDraft(draft.id)
    data.value = { ...data.value, drafts: (data.value.drafts || []).filter((d) => d.id !== draft.id) }
    return
  }
  if (await send('/drafts/remove', { id: draft.id, revision: draft.revision }, '草稿已删除')) {
    removeLocalDraft(draft.id)
    data.value = { ...data.value }
  }
}
function openList(list) {
  router.push({ path: route.path, query: { list: list.id } })
}
function applySaved(value) {
  criteria.value = { ...value.filter }
  ui.search = value.text
  expanded.value = false
}
function addFilter() {
  const saved = data.value.preferences.searches || []
  send(
    '/preferences',
    { searches: [{ text: ui.search, filter: criteria.value }, ...saved].slice(0, 8) },
    '已保存筛选',
  )
}
</script>
<template>
  <main>
    <router-link
      class="muted section"
      style="display: block"
      v-if="temporary && !search && !profile"
      to="/settings"
      >临时阅读 · 返回日常书架 ›</router-link
    >
    <div v-if="profile" class="row section">
      <h1>{{ author || (profile === me?.id ? me.name : '读者') }}</h1>
      <button v-if="profile !== me?.id" class="subtle" @click="follow('author', profile)">
        {{ following('author', profile) ? '已关注' : '关注' }}
      </button>
    </div>
    <header v-if="shelf" class="row section">
      <h1>书架</h1>
      <DeviceShelf ref="localShelf" @items="onDevice = $event; if (!$event.length) deviceOnly = false" />
      <span class="spacer" />
      <button @click="me ? router.push('/profile/' + me.id) : signedIn()">
        {{ me?.name || '登录' }}<ChevronRight />
      </button>
    </header>
    <section v-if="search" class="section stack">
      <div class="row">
        <label class="searchbox"
          ><Search /><input
            v-model.trim="ui.search"
            autofocus
            type="search"
            placeholder="作品、同人圈、作者或人物" /><button
            v-if="ui.search"
            @click="ui.search = ''"
            aria-label="清空"
          >
            <X /></button
        ></label>
        <button aria-label="筛选" @click="expanded = !expanded" :aria-expanded="expanded">
          <SlidersHorizontal />
        </button>
      </div>
      <div v-if="expanded" class="stack">
        <div class="pair">
          <select v-model="criteria.world" aria-label="世界" @change="criteria.person = ''">
            <option value="">全部世界</option>
            <option v-for="w in worlds" :value="w.id" :key="w.id">{{ w.title }}</option>
          </select>
          <select v-model="criteria.person" aria-label="角色">
            <option value="">全部角色</option>
            <option v-for="o in people" :value="o.ref" :key="o.ref">{{ o.name }}</option>
          </select>
          <select v-model="criteria.kind" aria-label="体裁">
            <option value="">全部体裁</option>
            <option v-for="(label, id) in kinds" :value="id" :key="id">{{ label }}</option>
          </select>
          <input v-model="criteria.author" placeholder="作者" />
          <input v-model="criteria.tags" placeholder="包含标签，逗号分隔" />
          <input v-model="criteria.except" placeholder="排除标签" />
          <input v-model="criteria.minimum" type="number" min="0" placeholder="最低字数" />
          <button class="subtle" @click="addFilter">保存筛选</button>
        </div>
        <div class="row">
          <label><input type="checkbox" v-model="criteria.complete" /> 只看完结</label>
          <label><input type="checkbox" v-model="criteria.human" /> 隐藏 AI 独立创作</label>
        </div>
      </div>
      <div v-if="data.preferences.searches?.length" class="line-tabs">
        <button v-for="(q, i) in data.preferences.searches" :key="i" @click="applySaved(q)">
          {{ q.text || q.filter.tags || kinds[q.filter.kind] || '筛选 ' + (i + 1) }}
        </button>
      </div>
      <small>{{ results.length }} 项结果</small>
    </section>
    <header v-else-if="selectedList" class="section row">
      <button @click="router.back()">{{ selectedList.title }} <X /></button>
      <button class="subtle" v-if="selectedList.owner !== me?.id" @click="follow('list', selectedList.id)">
        {{ following('list', selectedList.id) ? '已关注' : '关注合集' }}
      </button>
    </header>
    <nav v-else class="line-tabs section" aria-label="分栏">
      <button v-for="label in groups" :key="label" :aria-pressed="tab === label" @click="change(label)">
        {{ label }}
      </button>
    </nav>
    <div v-if="shelf && tab === '在读' && !selectedList && (onDevice.length || ui.problem)" class="row shelf-filters">
      <button v-if="onDevice.length" class="quiet" :aria-pressed="deviceOnly" @click="deviceOnly = !deviceOnly">
        <Check v-if="deviceOnly" /> 仅本机
      </button>
      <span class="spacer" />
      <button v-if="ui.problem && !deviceOnly" class="quiet" @click="reload">社区未连接 · 重试</button>
    </div>
    <FandomDirectory v-if="hasMatchingCircle" :search="ui.search" />
    <div v-if="tab === '合集' && !selectedList">
      <button class="row listing" v-for="list in allLists" :key="list.id" @click="openList(list)">
        {{ list.title }}<span>{{ list.works.length }} 篇 ›</span>
      </button>
      <p v-if="!allLists.length" class="empty">暂无公开合集</p>
    </div>
    <section v-else-if="shelf && tab === '草稿'" class="section">
      <div class="row listing" v-for="draft in allDrafts" :key="draft.id">
        <button class="row spacer" @click="write({ draft })">
          <strong>{{ draft.title || '未命名' }}</strong
          ><small>{{ draft.dirty ? '本地待同步 ›' : '继续写 ›' }}</small>
        </button>
        <button class="quiet" @click="removeDraft(draft)" aria-label="删除草稿"><Trash2 /></button>
      </div>
      <p v-if="!allDrafts.length" class="quiet">
        {{ me ? '未发布的草稿会保存在这里。' : '登录后可以跨设备继续写。' }}
      </p>
      <button class="action" @click="write()"><Plus />新建草稿</button>
    </section>
    <PullRefresh
      v-else
      v-model="loading"
      @refresh="reload"
      pulling-text="下拉刷新"
      loosing-text="松开刷新"
      loading-text="刷新中"
    >
      <template v-for="w in results.slice(0, limit)" :key="w.id">
        <div v-if="w.device" class="row listing shelf-item">
          <router-link class="spacer" :to="w.to">
            <div class="row"><strong>{{ w.title }}</strong><small class="device-label">本机</small></div>
            <small>{{ w.location }}</small>
            <p v-if="w.position?.snippet && w.position.snippet.trim() !== w.position.chapter" class="shelf-snippet">{{ w.position.snippet }}</p>
          </router-link>
          <button :aria-label="'管理《' + w.title + '》'" @click="localShelf.manage(w)"><Ellipsis /></button>
        </div>
        <router-link v-else-if="tab === '参与的世界'" :to="'/world/' + w.id" class="cover section">
          <Cover :source="w.thumbnail || w.cover" loading="lazy" />
          <h1>{{ w.title }}</h1>
          <p>{{ w.excerpt }}</p>
        </router-link>
        <router-link
          v-else-if="shelf && tab === '在读' && !selectedList"
          class="row listing shelf-item"
          :to="readLink(w, shelfStatus(w).chId)"
        >
          <div class="spacer">
            <div class="row">
              <strong>{{ w.title }}</strong>
              <small v-if="shelfStatus(w).unreadChapters > 0 && w.chapters.length > 1" class="update-pill">
                还有 {{ shelfStatus(w).unreadChapters }} 章未读
              </small>
            </div>
            <small>{{ shelfStatus(w).location }}</small>
            <p v-if="shelfStatus(w).snippet" class="shelf-snippet">“{{ shelfStatus(w).snippet }}”</p>
          </div>
          <ChevronRight />
        </router-link>
        <Feature
          v-else
          :item="w"
          :inside="hasMatchingCircle && searchCircles.length > 1 && searchCircles.length === w.fandoms.length"
        />
      </template>
      <div class="empty" v-if="!results.length && !hasMatchingCircle">
        <span v-if="search">没有匹配的作品</span>
        <button v-else-if="shelf && tab === '在读'" class="link" :disabled="!localShelf" @click="localShelf.open()">
          <Plus />导入本机书籍
        </button>
        <span v-else>这里还没有内容</span>
        <button class="quiet" v-if="!search" @click="router.push('/worlds?tab=世界')">
          逛逛世界 <ChevronRight />
        </button>
      </div>
      <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
      <button v-else-if="results.length && !(shelf && tab === '在读' && (ui.problem || deviceOnly || results.every(w => w.device)))" class="listing quiet" @click="reload"><RefreshCw />刷新</button>
    </PullRefresh>
  </main>
</template>
<style scoped>
.shelf-filters { padding: 0 var(--gutter); }
.shelf-filters button { font-size: 13px; padding: 0; }
.device-label { flex: none; margin-left: 6px; }
.shelf-item strong { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.shelf-item .spacer { min-width: 0; }
.shelf-item .row {
  gap: 8px;
}
.update-pill {
  color: var(--accent);
  font-size: 12px;
}
.shelf-snippet {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
