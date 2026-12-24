<script setup>
import InkIcon from './InkIcon.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PullRefresh } from 'vant'
import { data, follow, refresh, temporary, options } from './state'
import { isVisual } from '../../community/fandoms.mjs'
import { fandomFeed } from './fandomDirectory'
import {
  channelOf,
  worldTabs,
  libraryTabs,
  follows,
  lastRead,
  recommendations,
  selection,
} from './readingChannels'
import FrontIssue from './FrontIssue.vue'
import FandomDirectory from './FandomDirectory.vue'
import ReaderTopics from './ReaderTopics.vue'
import Feature from './Feature.vue'
import Cover from './Cover.vue'

const route = useRoute(),
  router = useRouter()
const channel = computed(() => channelOf(route))
const filters = computed(() =>
  channel.value === '世界' ? worldTabs : channel.value === '书库' ? libraryTabs : [],
)
const tab = computed(() => (filters.value.includes(route.query.tab) ? route.query.tab : filters.value[0]))
const formats = ['综合', '最新', '文字', '图画', '联动']
const format = computed(() => (formats.includes(route.query.format) ? route.query.format : '综合'))
const feed = computed(() => data.value.feed)
const archive = (w) => data.value.worlds[w.id]
const branched = computed(() => new Set(feed.value.filter((w) => w.id !== w.world).map((w) => w.world)))
const worlds = computed(() => {
  const roots = feed.value.filter((w) => w.kind === 'world')
  const rich = roots.filter(
    (w) =>
      !w.fandoms?.length ||
      branched.value.has(w.id) ||
      w.chapters.length > 1 ||
      data.value.worlds[w.id]?.objects.length,
  )
  return (rich.length ? rich : roots).sort((a, b) => Number(!!archive(b)?.map) - Number(!!archive(a)?.map))
})
const hasMap = (w) => !options.pure && archive(w)?.map && archive(w).objects.some((o) => Number.isFinite(o.x))
function waypoints(w) {
  const objects = archive(w)?.objects || []
  const place = objects.find((o) => o.kind === 'place')
  return [place, ...objects.filter((o) => o.kind === 'person')].filter(Boolean).slice(0, 2)
}
const newest = (a, b) => Date.parse(b.date) - Date.parse(a.date)
const current = computed(() => {
  if (channel.value !== '推荐' || temporary.value) return
  let time = 0,
    latest
  for (const work of feed.value) {
    if (!work.chapters.some((c) => !c.read)) continue
    const read = lastRead(work)
    if (read > time) {
      latest = work
      time = read
    }
  }
  return latest
})
const results = computed(() => {
  const rows = feed.value
  switch (channel.value) {
    case '推荐':
      return recommendations(rows.filter((w) => w !== current.value))
    case '关注':
      return rows.filter(follows).sort(newest)
    case '世界':
      return worlds.value
    case '书库':
      switch (tab.value) {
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
          return [...rows].sort(newest)
      }
    default:
      return []
  }
})
const limit = ref(12),
  loading = ref(false)
watch(
  () => route.fullPath,
  () => {
    limit.value = 12
  },
)
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <main>
    <router-link v-if="temporary" class="row section muted" to="/settings"
      >临时阅读 · 返回日常书架<InkIcon name="caret-right"
    /></router-link>
    <nav v-if="filters.length" class="filters" :aria-label="channel + '分类'">
      <button
        v-for="label of filters"
        :key="label"
        :aria-pressed="tab === label"
        @click="router.replace({ query: { tab: label } })"
      >
        {{ label === '同人圈' ? '圈子' : label }}
      </button>
      <router-link v-if="channel === '书库'" aria-label="筛选书库" to="/search?expanded=1"
        ><InkIcon name="sliders-horizontal"
      /></router-link>
    </nav>
    <nav v-if="tab === '同人'" class="line-tabs section" aria-label="同人筛选">
      <button
        v-for="label of formats"
        :key="label"
        :aria-pressed="format === label"
        @click="router.replace({ query: { tab, format: label } })"
      >
        {{ label }}
      </button>
    </nav>
    <ReaderTopics v-if="['人物', '关系', '主题'].includes(tab)" :kind="tab" :key="tab" />
    <FandomDirectory v-else-if="tab === '同人圈'" />
    <PullRefresh
      v-else
      v-model="loading"
      @refresh="reload"
      pulling-text="下拉刷新"
      loosing-text="松开刷新"
      loading-text="刷新中"
    >
      <section v-if="channel === '关注' && !results.length" class="section following">
        <h2>想看谁的更新？</h2>
        <p>关注作品、作者或同人圈，更新会按时间排在这里。</p>
        <div class="row" v-for="w in worlds.slice(0, 3)" :key="w.id">
          <router-link :to="'/world/' + w.id"
            ><strong>{{ w.title }}</strong
            ><small>{{ w.fandoms.join(' × ') || w.author }}</small></router-link
          >
          <button class="link" :aria-label="'关注《' + w.title + '》'" @click="follow('world', w.id)">
            关注
          </button>
        </div>
        <router-link class="row link" to="/worlds?tab=世界">浏览世界<InkIcon name="caret-right" /></router-link>
      </section>
      <template v-else>
        <FrontIssue v-if="channel === '推荐'" :items="results.slice(0, limit)" :current="current" />
        <template v-else>
          <router-link v-if="tab === '同人'" to="/worlds?tab=同人圈" class="row section link"
            >浏览同人圈<InkIcon name="caret-right"
          /></router-link>
          <template v-for="w of results.slice(0, limit)" :key="w.id">
            <article v-if="channel === '世界'" class="world-entry">
              <router-link
                v-if="hasMap(w)"
                class="map"
                :to="'/world/' + w.id + '?tab=档案#places'"
                :aria-label="w.title + '地图'"
              >
                <Cover :source="archive(w).map" loading="lazy" />
              </router-link>
              <router-link :to="'/world/' + w.id" class="world-title">
                <Cover
                  v-if="!hasMap(w)"
                  :source="w.thumbnail || w.cover || selection(w)?.image"
                  loading="lazy"
                />
                <small>{{ w.fandoms.join(' × ') || w.author }}</small>
                <h2>{{ w.title }}<InkIcon name="caret-right" /></h2>
              </router-link>
              <div class="places">
                <router-link
                  v-if="hasMap(w)"
                  :to="'/world/' + w.id + '?tab=档案#places'"
                  >地图</router-link
                >
                <router-link v-for="o of waypoints(w)" :key="o.id" :to="'/world/' + w.id + '/' + o.id">{{
                  o.name
                }}</router-link>
                <router-link v-if="!waypoints(w).length" :to="'/world/' + w.id + '?tab=原作'"
                  >读原作</router-link
                >
                <router-link v-if="branched.has(w.id)" :to="'/world/' + w.id + '?tab=二创'"
                  >看二创</router-link
                >
              </div>
            </article>
            <Feature v-else :item="w" reading :updates="channel === '关注'" />
          </template>
        </template>
        <p v-if="!results.length && !current" class="empty">没有符合条件的作品</p>
        <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
        <button class="listing quiet" v-else-if="results.length" @click="reload"><InkIcon name="arrows-clockwise" />刷新</button>
      </template>
    </PullRefresh>
  </main>
</template>
<style scoped>
.filters {
  display: flex;
  align-items: center;
  gap: clamp(2px, calc((100vw - 320px) / 8), 14px);
  padding: 4px calc(var(--gutter) - 6px) 10px;
  overflow: auto;
  scrollbar-width: none;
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
.filters a {
  margin-left: auto;
}
.world-entry {
  margin: 0 var(--gutter);
  padding: 20px 0 10px;
  border-bottom: 1px solid var(--hairline-soft);
  display: flow-root;
}
.world-entry:first-child {
  padding-top: 4px;
}
.world-title {
  display: block;
}
.world-title img {
  float: right;
  width: 23%;
  aspect-ratio: 4/5;
  border-radius: 6px;
  margin-left: 14px;
}
.map img {
  width: 100%;
  aspect-ratio: 2.55;
  max-height: 210px;
  border-radius: 8px;
  margin-bottom: 12px;
}
.world-entry h2 {
  margin: 4px 0;
}
.world-entry svg {
  margin: 0 0 2px 4px;
  width: 16px;
  color: var(--text-secondary);
}
.places {
  display: flex;
  gap: 0 16px;
  flex-wrap: wrap;
  color: var(--accent);
  font-size: 14px;
}
.places a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
@media (max-width: 347px) {
  .filters {
    gap: 0;
    padding-inline: 6px;
  }
}
.following {
  padding-block: 36px;
}
.following p {
  color: var(--text-secondary);
  margin: 8px 0 16px;
}
.following .row {
  padding: 16px 0;
}
.following div.row {
  border-bottom: 1px solid var(--hairline-soft);
}
.following small {
  margin-top: 3px;
}
</style>
