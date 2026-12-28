<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PullRefresh } from 'vant'
import { data, temporary } from '../shell/runtime/scope'
import { refresh } from '../shell/runtime/session'
import { send } from '../shell/runtime/actions'
import { isCentral } from '../../../community/discovery.mjs'
import { matchesFandom, isVisual } from '../../../community/fandoms.mjs'
import { kinds, tagList } from '../../../community/content.mjs'
import { directory, circleTerms, inCircles, fandomFeed } from '../world/public/fandomDirectory'
import Cover from '../shell/ui/Cover.vue'
import { storyWorld, startReading, searchTabs, libraryTabs, searchTab, classicalSelection } from './public/readingChannels'
import FandomDirectory from '../world/public/FandomDirectory.vue'
import ReaderTopics from './ReaderTopics.vue'
import Feature from './public/Feature.vue'
import WorldEntry from '../world/public/WorldEntry.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const route = useRoute(),
  router = useRouter()
const section = searchTab(route.query.tab)
const works = section === '作品'
const worldsOnly = section === '世界'
const tab = computed(() => (libraryTabs.includes(route.query.tab) ? route.query.tab : '全部'))
const formats = ['综合', '最新', '文字', '图画', '联动']
const format = computed(() => (formats.includes(route.query.format) ? route.query.format : '综合'))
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

const criteria = ref(readCriteria(route.query))
const queryText = (q) => (typeof q === 'string' ? q : '')
const term = ref(queryText(route.query.q))
function syncQuery() {
  if (route.path !== '/search' || section !== searchTab(route.query.tab)) return
  const query = { tab: route.query.tab, format: route.query.format }
  if (term.value) query.q = term.value
  if (expanded.value) query.expanded = '1'
  for (const [key, value] of Object.entries(criteria.value))
    if (value) query[key] = value === true ? '1' : String(value)
  if (router.resolve({ query }).fullPath !== route.fullPath) router.replace({ query })
}
watch([term, criteria, expanded], syncQuery, { deep: true })
watch(
  () => route.query,
  (q) => {
    limit.value = 12
    if (route.path !== '/search' || section !== searchTab(q.tab)) return
    term.value = queryText(q.q)
    expanded.value = q.expanded === '1'
    const next = readCriteria(q)
    if (Object.keys(next).some((k) => criteria.value[k] !== next[k])) criteria.value = next
  },
)
const all = computed(() => data.value.feed)
const worlds = computed(() => all.value.filter(storyWorld))
const searchCircles = computed(() => circleTerms(term.value))
const hasMatchingCircle = computed(
  () =>
    works &&
    term.value &&
    !expanded.value &&
    (searchCircles.value.length > 1 || directory.value.some((c) => matchesFandom(c.name, term.value))),
)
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
          term.value,
        ) || row.fandoms?.some((name) => matchesFandom(name, term.value))) &&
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

const branched = computed(() => new Set(all.value.filter((w) => w.id !== w.world).map((w) => w.world)))
const results = computed(() => {
  const rows = all.value.filter(matches)
  if (worldsOnly) return rows.filter(storyWorld)
  switch (tab.value) {
    case '古典选读':
      return rows.filter(classicalSelection)
    case '原创':
      return rows.filter((w) => w.kind === 'world' && !w.fandoms?.length)
    case '完结':
      return rows.filter((w) => w.complete)
    case '同人':
      return fandomFeed(rows, format.value, temporary.value)
    case '图画':
      return rows.filter((w) => isVisual(w.kind))
    case '命题':
      return rows.filter((w) => w.kind === 'prompt')
    default:
      return rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  }
})
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}
function applySaved(value) {
  criteria.value = { ...value.filter }
  term.value = value.text
  expanded.value = false
}
function addFilter() {
  const saved = data.value.preferences.searches || []
  send(
    '/preferences',
    { searches: [{ text: term.value, filter: criteria.value }, ...saved].slice(0, 8) },
    '已保存筛选',
  )
}
</script>
<template>
  <main>
    <nav aria-label="搜索范围" class="line-tabs scope section">
      <button
        v-for="label in searchTabs"
        :key="label"
        :aria-pressed="section === label"
        @click="section !== label && router.replace({ query: { tab: label } })"
      >
        {{ label }}
      </button>
    </nav>
    <FandomDirectory v-if="section === '同人圈'" />
    <ReaderTopics v-else-if="!works && !worldsOnly" :kind="section" />
    <template v-else>
      <section class="section stack find">
        <div class="row">
          <label class="searchbox"
            ><InkIcon name="magnifying-glass" /><input
              v-model.trim="term"
              type="search"
              :placeholder="works ? '作品、同人圈、作者或人物' : '作品名或作者'" /><button
              v-if="term"
              @click="term = ''"
              aria-label="清空"
            >
              <InkIcon name="x" /></button
          ></label>
          <button v-if="works" aria-label="筛选" @click="expanded = !expanded" :aria-expanded="expanded">
            <InkIcon name="sliders-horizontal" />
          </button>
        </div>

        <nav v-if="works && !expanded" class="filters" aria-label="作品分类">
          <button
            v-for="label of libraryTabs"
            :key="label"
            :aria-pressed="tab === label"
            @click="router.replace({ query: { ...route.query, tab: label, format: undefined } })"
          >
            {{ label }}
          </button>
        </nav>
        <nav v-if="tab === '同人'" class="line-tabs" aria-label="同人筛选">
          <button
            v-for="label in formats"
            :key="label"
            :aria-pressed="format === label"
            @click="router.replace({ query: { ...route.query, format: label } })"
          >
            {{ label }}
          </button>
        </nav>
        <div v-if="works && expanded" class="stack">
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
        <div v-if="works && data.preferences.searches?.length" class="line-tabs">
          <button v-for="(q, i) in data.preferences.searches" :key="i" @click="applySaved(q)">
            {{ q.text || q.filter.tags || kinds[q.filter.kind] || '筛选 ' + (i + 1) }}
          </button>
        </div>

        <small v-if="term || expanded">{{ results.length }} 项结果</small>
      </section>
      <FandomDirectory v-if="hasMatchingCircle" :search="term" />
      <PullRefresh
        v-model="loading"
        @refresh="reload"
        pulling-text="下拉刷新"
        loosing-text="松开刷新"
        loading-text="刷新中"
      >
        <section v-if="tab === '图画'" class="gallery section">
          <router-link v-for="w in results.slice(0, limit)" :key="w.id" :to="startReading(w).link">
            <Cover :source="w.thumbnail || w.cover" loading="lazy" />
            <strong>{{ w.title }}</strong>
            <small>{{ kinds[w.kind] }} · {{ w.author }}</small>
          </router-link>
        </section>
        <template v-for="w in tab === '图画' ? [] : results.slice(0, limit)" :key="w.id">
          <WorldEntry v-if="worldsOnly" :book="w" :branched="branched.has(w.id)" />
          <Feature
            v-else
            reading
            :item="w"
            :inside="
              hasMatchingCircle && searchCircles.length > 1 && searchCircles.length === w.fandoms.length
            "
          />
        </template>
        <div class="empty" v-if="!results.length && !hasMatchingCircle">
          {{ worldsOnly ? '没有匹配的世界' : '没有匹配的作品' }}
        </div>
        <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
        <button v-else-if="results.length" class="listing quiet" @click="reload">
          <InkIcon name="arrows-clockwise" />刷新
        </button>
      </PullRefresh>
    </template>
  </main>
</template>
<style scoped>
.gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 19px 13px;
}
.gallery img {
  display: block;
  width: 100%;
  aspect-ratio: 4/5;
  object-fit: cover;
  object-position: center top;
  border-radius: 6px;
  margin-bottom: 7px;
}
.gallery strong {
  font: 600 15px/1.5 var(--font-interface);
  line-break: strict;
}
.gallery small {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.pinix .scope,
.filters {
  display: flex;
  justify-content: space-between;
  gap: 0;
}
.pinix .scope button {
  min-width: 44px;
  min-height: 48px;
}
.filters {
  margin-inline: -5px;
  overflow: auto;
  scrollbar-width: none;
}
.find {
  gap: 6px;
  padding-bottom: 0;
}
.filters > * {
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
  color: var(--text-secondary);
  white-space: nowrap;
  font-size: 14px;
}
.filters button {
  position: relative;
  padding: 0 6px;
}
.filters button[aria-pressed='true'] {
  color: var(--text-primary);
  font-weight: 600;
}
.filters button[aria-pressed='true']::before {
  content: '';
  position: absolute;
  inset: 6px 0;
  background: var(--text-primary);
  opacity: 0.075;
  border-radius: var(--control-radius);
}
</style>
