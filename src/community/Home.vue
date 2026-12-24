<script setup>
import InkIcon from './InkIcon.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PullRefresh, showConfirmDialog } from 'vant'
import { data, me, refresh, ui, write, following, follow, send } from './state'
import { localDraftSummaries, removeLocalDraft } from './useDraft'
import Feature from './Feature.vue'
import Reading from './Reading.vue'
import { channelOf } from './readingChannels'
import Bookshelf from './Bookshelf.vue'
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
  return []
})
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}
watch(
  [tab, () => ui.search, criteria],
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
  <Reading v-if="search && channelOf(route) !== '此刻'" />
  <Bookshelf v-else-if="shelf && !selectedList && ['在读', '收藏'].includes(tab)" :tab="tab" />
  <main v-else>
    <div v-if="profile" class="row section">
      <h1>{{ author || (profile === me?.id ? me.name : '读者') }}</h1>
      <button v-if="profile !== me?.id" class="subtle" @click="follow('author', profile)">
        {{ following('author', profile) ? '已关注' : '关注' }}
      </button>
    </div>
    <header v-if="shelf" class="bar">
      <router-link
        class="shelf-back"
        :to="tab === '合集' || selectedList ? '/shelf' : '/writing'"
        aria-label="返回"
        ><InkIcon name="caret-left"
      /></router-link>
      <strong>{{ selectedList ? '合集' : tab === '创作' ? '已发布' : tab }}</strong>
    </header>
    <section v-if="search" class="section stack">
      <div class="row">
        <label class="searchbox"
          ><InkIcon name="magnifying-glass" /><input
            v-model.trim="ui.search"
            autofocus
            type="search"
            placeholder="作品、同人圈、作者或人物" /><button
            v-if="ui.search"
            @click="ui.search = ''"
            aria-label="清空"
          >
            <InkIcon name="x" /></button
        ></label>
        <button aria-label="筛选" @click="expanded = !expanded" :aria-expanded="expanded">
          <InkIcon name="sliders-horizontal" />
        </button>
      </div>
      <nav v-if="!ui.search && !expanded" class="browse" aria-label="浏览作品">
        <router-link to="/search?tab=世界">作品</router-link>
        <router-link to="/worlds?tab=书库">书库</router-link>
        <router-link to="/worlds?tab=同人圈">同人圈</router-link>
        <router-link v-for="name in ['人物', '关系', '主题']" :key="name" :to="'/worlds?tab=' + name">{{
          name
        }}</router-link>
      </nav>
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
      <button @click="router.back()">{{ selectedList.title }} <InkIcon name="x" /></button>
      <button class="subtle" v-if="selectedList.owner !== me?.id" @click="follow('list', selectedList.id)">
        {{ following('list', selectedList.id) ? '已关注' : '关注合集' }}
      </button>
    </header>
    <nav v-else-if="profile" class="line-tabs section" aria-label="分栏">
      <button v-for="label in groups" :key="label" :aria-pressed="tab === label" @click="change(label)">
        {{ label }}
      </button>
    </nav>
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
        <button class="quiet" @click="removeDraft(draft)" aria-label="删除草稿"><InkIcon name="trash" /></button>
      </div>
      <p v-if="!allDrafts.length" class="quiet">
        {{ me ? '未发布的草稿会保存在这里。' : '登录后可以跨设备继续写。' }}
      </p>
      <button class="action" @click="write()"><InkIcon name="plus" />新建草稿</button>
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
        <router-link v-if="tab === '参与的世界'" :to="'/world/' + w.id" class="cover section">
          <Cover :source="w.thumbnail || w.cover" loading="lazy" />
          <h1>{{ w.title }}</h1>
          <p>{{ w.excerpt }}</p>
        </router-link>
        <Feature
          v-else
          :item="w"
          :inside="hasMatchingCircle && searchCircles.length > 1 && searchCircles.length === w.fandoms.length"
        />
      </template>
      <div class="empty" v-if="!results.length && !hasMatchingCircle">
        <span v-if="search">没有匹配的作品</span>
        <span v-else>这里还没有内容</span>
        <button class="quiet" v-if="!search" @click="router.push('/worlds?tab=世界')">
          逛逛世界 <InkIcon name="caret-right" />
        </button>
      </div>
      <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
      <button v-else-if="results.length" class="listing quiet" @click="reload"><InkIcon name="arrows-clockwise" />刷新</button>
    </PullRefresh>
  </main>
</template>
<style scoped>
.shelf-back {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
}
.browse {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
}
.browse a {
  display: grid;
  place-items: center;
  min-height: 44px;
  min-width: 44px;
}
</style>
