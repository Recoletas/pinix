<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Search, X, SlidersHorizontal, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'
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
import FrontIssue,{inIssue} from './FrontIssue.vue'
import ReaderTopics from './ReaderTopics.vue'
import { isCentral } from '../../community/discovery.mjs'
import Cover from './Cover.vue'
import FandomDirectory from './FandomDirectory.vue'
import { directory, circleTerms, inCircles, fandomFeed } from './fandomDirectory'
import { matchesFandom } from '../../community/fandoms.mjs'
import { kinds, tagList, readKey } from '../../community/content.mjs'
const route = useRoute(),
  router = useRouter()
const shelf = route.path === '/shelf',
  catalog = route.path === '/worlds',
  search = route.path === '/search',
  profile = route.params.user
const groups = shelf
  ? ['在读', '收藏', '合集', '创作', '草稿']
  : profile
    ? ['作品', '参与的世界', '合集']
    : catalog
      ? ['同人圈', '人物', '关系', '主题', '作品世界', '关注']
      : search
        ? []
        : ['选读','发现', '关注', '同人', '命题']
const tab = computed(() => {
  const key=groups.includes(route.query.tab)?route.query.tab:groups[0]||''
  return key==='选读'&&(temporary.value||!data.value.feed.some(inIssue))?'发现':key
})
const formats = computed(() =>
  tab.value === '同人' ? ['综合', '最新', '文字', '图画', '联动'] : ['综合', '偏文字', '偏插画'],
)
const format = computed({
  get: () => (formats.value.includes(route.query.format) ? route.query.format : '综合'),
  set: (value) =>
    router.replace({
      path: route.path,
      query: { ...route.query, format: value === '综合' ? undefined : value },
    }),
})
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
const followsCircle = computed(() => tab.value === '关注' && directory.value.some((c) => c.following))
const worldCatalog = computed(() => {
  const branched = new Set(all.value.filter((w) => w.parent).map((w) => w.world))
  return worlds.value.filter(
    (w) =>
      !w.fandoms?.length ||
      branched.has(w.id) ||
      w.chapters.length > 1 ||
      data.value.worlds[w.id]?.objects.length,
  )
})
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
  names.push(...(row.entities || []).filter(isCentral).map(e=>e.name))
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
function follows(row) {
  return (
    following('world', row.world) ||
    row.fandoms?.some((name) => following('fandom', name)) ||
    following('author', row.authorId) ||
    row.entities?.some(e=>isCentral(e) && following('entity',e.id)) ||
    row.tags.some((t) => following('tag', t)) ||
    row.characters.some((id) => following('character', row.world + ':' + id)) ||
    data.value.lists.some((l) => following('list', l.id) && l.works.includes(row.id))
  )
}
function lastRead(row) {
  const pos = latestPosition(row)
  return Math.max(
    0,
    pos?.time || 0,
    ...row.chapters.map((ch) => Number(data.value.progress[readKey(row, ch.id)]) || 0),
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
  if (catalog)
    return tab.value === '关注' ? worlds.value.filter((w) => following('world', w.id)) : worldCatalog.value
  if (search) return all.value.filter(matches)
  if (shelf) {
    if (tab.value === '创作') return all.value.filter((w) => w.authorId === me.value?.id)
    if (tab.value === '收藏') return all.value.filter((w) => reacted('save', w.id))
    return all.value.filter(lastRead).sort((a, b) => lastRead(b) - lastRead(a))
  }
  if (tab.value === '关注') return all.value.filter(follows)
  if (tab.value === '同人') return fandomFeed(all.value, format.value, temporary.value)
  if (tab.value === '命题') return all.value.filter((w) => w.kind === 'prompt')
  if (format.value === '综合') return all.value
  const rows = [...all.value]
  const score = (w) => Number(['illustration', 'comic'].includes(w.kind) === (format.value === '偏插画'))
  return rows.sort((a, b) => score(b) - score(a))
})
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}
watch(
  [tab, format, () => ui.search, criteria],
  () => {
    limit.value = 12
  },
  { deep: true },
)
function change(label) {
  if (label === tab.value) return
  router.replace({ path: route.path, query: { ...route.query, tab: label, format: undefined,topic:undefined,cameo:undefined } })
  window.scrollTo({top:0,behavior:'instant'})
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
    <nav v-else-if="tab!=='选读'" class="line-tabs section" :class="{directory:catalog}" aria-label="分栏">
      <button v-for="label in groups" :key="label" :aria-pressed="tab === label" @click="change(label)">
        {{ label }}
      </button>
      <select
        v-if="route.path === '/' && (tab === '发现' || tab === '同人')"
        v-model="format"
        :aria-label="tab === '发现' ? '发现偏好' : '同人筛选'"
        class="simple"
      >
        <option v-for="label of formats" :key="label">{{ label }}</option>
      </select>
    </nav>
    <FandomDirectory v-if="hasMatchingCircle" :search="ui.search" />
    <FandomDirectory v-if="tab === '关注' && !shelf && !profile" following />
    <FrontIssue v-if="tab==='选读'" />
    <ReaderTopics v-else-if="catalog && ['人物','关系','主题'].includes(tab)" :kind="tab" :key="tab" />
    <FandomDirectory v-else-if="catalog && tab === '同人圈'" />
    <FandomDirectory
      v-else-if="route.path === '/' && tab === '同人' && format === '综合' && !results.length"
    />
    <div v-else-if="tab === '合集' && !selectedList">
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
      <router-link v-if="tab === '同人'" to="/worlds" class="section row link"
        >浏览同人圈<ChevronRight
      /></router-link>
      <template v-for="w in results.slice(0, limit)" :key="w.id">
        <router-link v-if="catalog || tab === '参与的世界'" :to="'/world/' + w.id" class="cover section">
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
      <div class="empty" v-if="!results.length && !hasMatchingCircle && !followsCircle">
        <span v-if="search">没有匹配的作品</span>
        <span v-else-if="tab === '同人'">还没有这类同人作品</span>
        <span v-else-if="tab === '关注'">关注同人圈、作品或作者，在这里读到更新。</span>
        <span v-else-if="tab === '在读'">读过的章节会留在这里。</span>
        <span v-else>这里还没有内容</span>
        <button class="link" v-if="tab === '同人'" @click="format = '综合'">查看全部同人</button>
        <button class="quiet" v-else-if="!search" @click="router.push('/worlds')">
          逛逛世界 <ChevronRight />
        </button>
      </div>
      <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
      <button v-else-if="results.length" class="listing quiet" @click="reload"><RefreshCw />刷新</button>
    </PullRefresh>
  </main>
</template>
<style scoped>
.pinix .line-tabs.directory{gap:clamp(10px,calc((100vw - 256px)/5),24px);justify-content:space-between}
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
