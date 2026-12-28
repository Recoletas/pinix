<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { isVisual, circleLink, matchesFandom } from '../../../community/fandoms.mjs'
import { authorship, isTopic } from '../../../community/content.mjs'
import { findCircle, blockedCircle, circleTerms, circleWorks, inCircles } from './public/fandomDirectory'
import { follow, write, send } from '../shell/runtime/actions'
import { following, data, preview } from '../shell/runtime/scope'
import { back, menu } from '../shell/runtime/navigation'
import { highlight, byReply } from '../social/public/topicVisits'
import { selection, startReading, fullStory, storyWorld } from '../reading/public/readingChannels'
import Feature from '../reading/public/Feature.vue'
import WorldHeader from './public/WorldHeader.vue'
import WorldThreads from './WorldThreads.vue'
import Sheet from '../shell/ui/Sheet.vue'
import Cover from '../shell/ui/Cover.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ circleName: String, memory: Object })
defineEmits(['switch'])
const names = computed(() => circleTerms(props.circleName))
const joint = computed(() => names.value.length > 1)
const hidden = computed(() => names.value.map(blockedCircle).find(Boolean))
const name = computed(() => names.value.join(' × '))
const circle = computed(() => !joint.value && findCircle(name.value))
const all = computed(() => circleWorks(names.value).filter((w) => !isTopic(w)))
// The same work may have two fandom names. Every topic is still a single
// published work in the viewer's projected feed with its own reply ids.
const topics = computed(() => {
  const roots = new Set(all.value.map((w) => w.id))
  return data.value.feed
    .filter(
      (w) =>
        isTopic(w) &&
        (roots.has(w.world) || roots.has(w.parent?.id) || (w.fandoms && inCircles(w, names.value))),
    )
    .sort(byReply)
})
const tabs = computed(() => (topics.value.length ? ['首页', '讨论'] : ['首页']))
const view = ref(tabs.value.includes(props.memory.page) ? props.memory.page : '首页')
const panel = ref('')
const spotlight = computed(() => highlight(topics.value))
watch(tabs, (values) => {
  if (!values.includes(view.value)) view.value = '首页'
})
const tab = ref(props.memory.format || '全部'),
  term = ref(''),
  sort = ref(props.memory.sort || '最新'),
  limit = ref(props.memory.limit || 12)
watch([view, tab, sort, limit], ([page, format, order, count]) => {
  Object.assign(props.memory, { page, format, sort: order, limit: count })
})
const active = computed(() => following('fandom', name.value))
const labels = computed(() => {
  const tags = new Set()
  for (const item of all.value) {
    for (const value of [...item.fandoms, ...item.tags]) {
      if (!names.value.includes(value)) tags.add(value)
    }
  }
  return [...tags].slice(0, 12)
})
const list = computed(() => {
  const token = term.value.trim().toLocaleLowerCase()
  return all.value
    .filter((w) => {
      if (tab.value === '图画' && !isVisual(w.kind)) return false
      if (tab.value === '文字' && isVisual(w.kind)) return false
      if (tab.value === '联动' && w.fandoms.length < 2) return false
      return (
        !token ||
        w.fandoms.some((n) => !names.value.includes(n) && matchesFandom(n, token)) ||
        [
          w.title,
          w.excerpt,
          w.author,
          ...w.tags,
          ...(w.cast || []).flatMap((p) => [p.name, ...(p.aliases || [])]),
        ].some((s) => s?.toLocaleLowerCase().includes(token))
      )
    })
    .sort((a, b) => (sort.value === '喜欢' && b.likes - a.likes) || new Date(b.date) - new Date(a.date))
})
function selectTab(name, reset = false) {
  tab.value = name
  limit.value = 12
  if (reset) term.value = ''
}
function create(kind, prompt = '') {
  panel.value = ''
  write({ kind, fandoms: [...names.value], prompt, intent: isVisual(kind) ? 'upload' : '' })
}

const filtering = computed(() => Boolean(term.value || tab.value !== '全部' || sort.value !== '最新'))
const lead = computed(() => {
  if (filtering.value) return
  return all.value.find((w) => w.featured)
    || all.value.find(w => fullStory(w) && w.cover)
    || all.value.find(fullStory)
    || all.value.find((w) => w.source && w.cover)
    || all.value.find((w) => selection(w)?.image)
    || all.value[0]
})
const rest = computed(() => list.value.filter((w) => w !== lead.value))
const panelTitle = computed(() => (panel.value === 'filter' ? '筛选圈内作品' : name.value))
function select(t, reset = t === view.value) {
  const positions = props.memory.positions
  positions[view.value] = window.scrollY
  view.value = t
  nextTick(() => window.scrollTo(0, reset ? 0 : positions[t] || 0))
}
function applyFilters() {
  select('首页', true)
  panel.value = ''
}
function clear() {
  selectTab('全部', true)
  sort.value = '最新'
}
function more() {
  panel.value = 'more'
}
function backHere() {
  if (panel.value) return false
  if (filtering.value && view.value === '首页') {
    clear()
    return true
  }
  return false
}
defineExpose({ back: backHere })
</script>
<template>
  <WorldHeader
    :title="name || '圈子'"
    :active="view"
    :tabs="hidden ? [] : tabs"
    @switch="$emit('switch')"
    @select="select"
    @back="backHere() || back('/worlds')"
    @more="more"
    @search="panel = 'filter'"
  />
  <div v-if="hidden" class="empty">
    已屏蔽「{{ hidden.id }}」
    <button class="link" @click="send('/block', { type: 'fandom', id: hidden.id, active: false }, '已恢复')">
      恢复显示
    </button>
  </div>
  <div v-else-if="names.length > 8 || !name" class="empty">
    {{ name ? '最多同时查看 8 个圈子' : '未找到这个圈子' }}
  </div>
  <WorldThreads v-else-if="view === '讨论'" class="section" :items="topics" />
  <template v-else>
    <section v-if="lead" class="opening section">
      <router-link class="feature-main" :class="{ bound: lead.source?.worldArchive }" :to="startReading(lead).link">
        <Cover :source="lead.cover || selection(lead)?.image || lead.thumbnail" loading="eager" />
        <h2>{{ lead.title }}</h2>
        <p>{{ selection(lead)?.quote || lead.excerpt }}</p>
      </router-link>
      <div class="row credit">
        <router-link :to="'/profile/' + lead.authorId">{{ lead.author }}</router-link>
        <small v-if="lead.ai !== 'human'">{{ authorship[lead.ai] }}</small>
        <span class="spacer" />
        <router-link v-if="storyWorld(lead)" :to="'/world/' + lead.world">作品世界 <InkIcon name="caret-right" /></router-link>
        <button v-if="!preview" aria-label="作品操作" @click="menu(lead)">
          <InkIcon name="dots-three" />
        </button>
      </div>
      <WorldThreads v-if="spotlight" :items="[spotlight]" brief />
    </section>
    <div v-if="rest.length || filtering" class="section row section-heading">
      <h2 class="spacer">作品</h2>
      <button v-if="filtering" @click="clear">清除筛选</button>
      <button aria-label="筛选圈内作品" @click="panel = 'filter'">筛选<InkIcon name="caret-down" /></button>
    </div>
    <template v-for="work in rest.slice(0, limit)" :key="work.id">
      <div v-if="work.fandoms.length > names.length" class="section cross">
        <router-link
          v-for="other in work.fandoms.filter((n) => !names.includes(n))"
          :key="other"
          :to="circleLink(other)"
        >
          联动 · {{ other }} <InkIcon name="caret-right" />
        </router-link>
      </div>
      <Feature :item="work" inside />
    </template>
    <button v-if="rest.length > limit" class="listing quiet" @click="limit += 12">继续浏览</button>
    <div v-if="!list.length" class="empty">
      <template v-if="filtering"
        >没有符合条件的作品<button class="link" @click="clear">查看全部</button></template
      >
      <button v-else-if="!preview" class="action" @click="create('world')">
        {{ joint ? '写联动' : '写同人' }}
      </button>
      <span v-else>暂时没有作品</span>
    </div>
  </template>
  <Sheet :show="!!panel" :title="panelTitle" @close="panel = ''">
    <div v-if="panel === 'more'" class="actions">
      <button v-if="!joint && !preview && !hidden" :aria-pressed="active" @click="follow('fandom', name)">
        <InkIcon :name="active ? 'check' : 'plus'" />{{ active ? '已关注' : '关注' }}
      </button>
      <button v-if="!preview" @click="create('world')">
        <InkIcon name="pencil-line" />{{ joint ? '写联动' : '写同人' }}
      </button>
      <button v-if="!preview" @click="create('illustration')"><InkIcon name="images" />发图画</button>
      <button v-if="circle?.prompt && !preview" @click="create('world', circle.prompt)">
        {{ circle.prompt }}
      </button>
      <router-link to="/search?tab=同人圈"><InkIcon name="compass" />全部圈子</router-link>
    </div>
    <form v-else class="stack" @submit.prevent="applyFilters">
      <label class="searchbox"
        ><InkIcon name="magnifying-glass" />
        <input v-model="term" type="search" placeholder="作品、作者、角色或标签" aria-label="圈内搜索" />
      </label>
      <div class="filters">
        <button
          type="button"
          v-for="t in joint ? ['全部', '文字', '图画'] : ['全部', '文字', '图画', '联动']"
          :key="t"
          :aria-pressed="tab === t"
          @click="selectTab(t)"
        >
          {{ t }}
        </button>
      </div>
      <div class="filters">
        <button
          type="button"
          v-for="s in ['最新', '喜欢']"
          :key="s"
          :aria-pressed="sort === s"
          @click="sort = s"
        >
          {{ s }}
        </button>
      </div>
      <div v-if="labels.length" class="filters tags">
        <button
          type="button"
          v-for="tag in labels"
          :key="tag"
          :aria-pressed="term === tag"
          @click="term = term === tag ? '' : tag"
        >
          {{ tag }}
        </button>
      </div>
      <button class="action">查看作品</button>
    </form>
  </Sheet>
</template>
<style scoped>
.opening {
  padding-top: 14px;
}
.opening .feature-main {
  display: block;
  color: inherit;
}
.feature-main img {
  width: 100%;
  aspect-ratio: 16/9;
  object-fit: cover;
  display: block;
  margin: 0 0 18px;
  border-radius: 5px;
}
.feature-main.bound img { float: right; width: 27%; height: auto; aspect-ratio: auto; margin: 0 0 12px 16px; }
.feature-main h2 {
  font: 700 24px/1.45 var(--book-type);
  text-wrap: balance;
}
.feature-main p {
  margin: 10px 0 4px;
  font: 18px/1.8 var(--font-body);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-line;
}
.credit {
  padding: 4px 0 12px;
  border-bottom: 1px solid var(--hairline-soft);
  color: var(--text-secondary);
  font-size: 13px;
  gap: 8px;
}
.credit a,
.cross a {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
}
.credit a svg,
.cross svg,
.section-heading svg {
  width: 14px;
  height: 14px;
}
.credit button {
  margin-right: -10px;
}
.section-heading {
  padding-top: 14px;
}
.section-heading h2 {
  font: 700 21px/1.45 var(--book-type);
}
.section-heading button,
.cross {
  color: var(--text-secondary);
  font-size: 14px;
}
.cross {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.filters button {
  color: var(--text-secondary);
  border-radius: 10px;
}
.filters button[aria-pressed='true'] {
  color: var(--text-primary);
  background: var(--accent-light);
  font-weight: 600;
}
.tags {
  font-size: 14px;
  border-top: 1px solid var(--hairline-soft);
}
</style>
