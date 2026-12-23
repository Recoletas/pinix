<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import { circleLink } from '../../community/fandoms.mjs'
import { useRoute, useRouter } from 'vue-router'
import {
  ChevronLeft,
  Ellipsis,
  ChevronRight,
  SquarePen,
  BookOpen,
  Check,
  MapPinned,
  Users,
  Clock3,
} from 'lucide-vue-next'
import {
  data,
  menu,
  selectObject,
  back,
  card,
  follow,
  following,
  options,
  fromProgress,
  readLink,
  write,
  notice,
  api,
  signedIn,
} from './state'
import { roles, kinds, modes } from '../../community/content.mjs'
import Feature from './Feature.vue'
import Cover from './Cover.vue'
const Atlas = defineAsyncComponent(() => import('./Atlas.vue'))
const route = useRoute(),
  router = useRouter()
const id = route.params.id
const book = computed(() => card(id))
const archive = computed(() => data.value.worlds[id])
const object = computed(() => archive.value?.objects.find((o) => o.id === route.params.object))
function passageLink(line) {
  const link = readLink(book.value, line.chapter, book.value.version)
  link.query.p = line.paragraph
  return link
}
function focusMap() {
  if (route.hash === '#places') document.getElementById('places')?.scrollIntoView()
}
const tab = computed(() => route.query.tab || '精选')
const isTalk = (row) => ['prompt', 'discussion', 'analysis', 'recommendation'].includes(row.kind)
const creations = computed(() => data.value.feed.filter((item) => item.world === id && item.id !== id))
const filter = ref(''),
  group = ref(''),
  form = ref(''),
  perspective = ref(''),
  collection = ref('')
const stories = computed(() => creations.value.filter((item) => !isTalk(item)))
const lists = computed(() =>
  data.value.lists.filter((l) => stories.value.some((item) => l.works.includes(item.id))),
)
const branches = computed(() => {
  const counts = {}
  for (const { parent,plot } of creations.value){
    const source=plot?.chapter||parent?.chapter
    if (
      parent?.id === id &&
      (parent.currentVersion || parent.version) === book.value.version &&
      source
    )
      counts[source] = (counts[source] || 0) + 1
  }
  return counts
})
const tabs = ['精选', '原作', '二创', '档案', '讨论']
const featuredWorks = computed(() => creations.value.filter((item) => item.featured))
const spotlightEntities = computed(() =>
  (archive.value?.objects || []).filter((o) => ['person', 'place'].includes(o.kind)).slice(0, 8),
)
const curatedRest = computed(() => creations.value.filter((item) => !item.featured))
const current = computed(() => {
  if (object.value)
    return creations.value.filter(
      (item) => item.characters.includes(object.value.id) || item.related?.includes(object.value.id),
    )
  if (tab.value === '讨论') return creations.value.filter(isTalk)
  if (tab.value === '二创') {
    const { parent, v, chapter } = route.query
    const list = lists.value.find((l) => l.id === collection.value)
    return (parent ? creations.value : stories.value).filter(
      (item) =>
        (!parent ||
          (item.parent?.id === parent &&
            (item.parent.version === v || item.parent.currentVersion === v) &&
            (item.plot?.chapter||item.parent.chapter) === chapter)) &&
        (!group.value || item.characters.includes(group.value)) &&
        (!filter.value || item.tags.includes(filter.value)) &&
        (!form.value || item.kind === form.value) &&
        (!perspective.value || item.mode === perspective.value) &&
        (!list || list.works.includes(item.id)),
    )
  }
  return [...creations.value].sort((a, b) => Number(b.featured) - Number(a.featured))
})
const chapters = computed(() => book.value?.chapters || [])
const at = computed(() => fromProgress(book.value))
const picked = computed(() => archive.value.objects.filter((o) => o.kind === 'person'))
const events = computed(() =>
  archive.value.objects
    .filter((o) => o.kind === 'event')
    .sort(
      (a, b) =>
        chapters.value.findIndex((c) => c.id === a.at) - chapters.value.findIndex((c) => c.id === b.at),
    ),
)
const links = computed(() =>
  archive.value.facts.filter((f) => f.subject === object.value.id || f.object === object.value.id),
)
function related(id) {
  return archive.value.objects.find((o) => o.id === id)
}
const assigned = computed(
  () =>
    new Set(
      [...object.value.related, ...links.value.flatMap((f) => [f.subject, f.object])].filter(
        (o) => o && o !== object.value.id,
      ),
    ),
)
const knowledge = computed(() =>
  archive.value.facts.filter((f) => f.knownBy.includes(object.value.id) && !links.value.includes(f)),
)
const charKey = computed(() => id + ':' + object.value.id)
function switchTab(t) {
  router.replace({ path: route.path, query: { tab: t } })
}
function createFromWorld(intent = 'write') {
  if (!book.value) return
  const o = object.value
  const currentAt = at.value || ''
  if (o?.kind === 'person') {
    write({
      world: id,
      mode: 'viewpoint',
      kind: intent === 'draw' ? 'illustration' : 'side_story',
      intent,
      characters: [o.id],
      at: currentAt,
      scenePrompt: o.visual || '',
    })
    return
  }
  if (o?.kind === 'place') {
    write({
      world: id,
      mode: 'free',
      kind: intent === 'draw' ? 'illustration' : 'side_story',
      intent,
      related: [o.id],
      at: currentAt,
      scenePrompt: o.visual || o.text?.slice(0, 200) || '',
    })
    return
  }
  write({ world: id, at: currentAt })
}
async function download(format) {
  if (!signedIn()) return
  try {
    const { exportTavern } = await import('./files')
    const result = await api('/tavern/' + id)
    await exportTavern(result, object.value, format)
  } catch (e) {
    notice(e.message)
  }
}
</script>
<template>
  <header class="bar">
    <button aria-label="返回" @click="back('/worlds')"><ChevronLeft /></button>
    <span v-if="object">{{ book.title }}</span>
    <div class="spacer"></div>
    <button
      v-if="book && book.policy.fork && !object"
      aria-label="参与创作"
      @click="createFromWorld('write')"
    >
      <SquarePen />
    </button>
    <button v-if="book" aria-label="更多" @click="menu(book)"><Ellipsis /></button>
  </header>
  <main v-if="book && archive" class="world">
    <template v-if="route.params.object">
      <article v-if="object" class="section folder stack">
        <div class="row">
          <div>
            <small>{{ roles[object.kind] }}</small>
            <h1>{{ object.name }}</h1>
          </div>
          <button class="subtle" v-if="object.kind === 'person'" @click="follow('character', charKey)">
            {{ following('character', charKey) ? '已关注' : '关注角色' }}
          </button>
        </div>
        <p>{{ object.text }}</p>
        <p v-if="object.visual" class="muted">固定视觉特征：{{ object.visual }}</p>
        <div v-if="book.policy.fork && ['person', 'place'].includes(object.kind)" class="row">
          <button v-if="object.kind === 'person'" class="subtle" @click="createFromWorld('write')">
            <SquarePen />以 TA 的视角创作
          </button>
          <button class="subtle" @click="createFromWorld('draw')">
            {{ object.kind === 'person' ? '画人物' : '为这里画一幅画' }}
          </button>
          <button v-if="object.kind === 'place'" class="quiet" @click="createFromWorld('write')">
            在此地写故事
          </button>
        </div>
        <Atlas
          v-if="archive.map && !options.pure && Number.isFinite(object.x)"
          :key="object.id"
          :archive="archive"
          :focus="object.id"
          @select="selectObject(id, $event)"
        />
        <router-link
          v-for="line in object.passages"
          :key="line.chapter + '-' + line.paragraph"
          :to="passageLink(line)"
          class="passage"
          >{{ line.quote }}<small>回到原文 ›</small></router-link
        >
        <router-link v-if="object.at && !object.passages?.length" :to="readLink(book, object.at)" class="link"
          ><BookOpen /> {{ chapters.find((c) => c.id === object.at)?.title || '关联原文' }}</router-link
        >
        <template v-if="links.length">
          <h3>已读经历</h3>
          <router-link v-for="f in links" :key="f.id" :to="readLink(book, f.at)"
            >{{ related(f.subject)?.name }} · {{ f.text }} <ChevronRight
          /></router-link>
        </template>
        <template v-if="knowledge.length">
          <h3>此时已知</h3>
          <router-link v-for="f in knowledge" :key="f.id" :to="readLink(book, f.at)"
            >{{ related(f.subject)?.name }} · {{ f.text }} <ChevronRight
          /></router-link>
        </template>
        <div v-if="assigned.size" class="related">
          <router-link v-for="other in assigned" :key="other" :to="'/world/' + id + '/' + other"
            >{{ related(other)?.name }} ›</router-link
          >
        </div>
        <details v-if="book.policy.tavern && object.kind === 'person'">
          <summary>导出角色卡</summary>
          <div class="actions">
            <button @click="download('v3')">V3 · JSON</button
            ><button @click="download('v2')">V2 · JSON</button>
            <button @click="download('png')">V3 · PNG</button>
          </div>
        </details>
      </article>
      <div v-else class="empty">这份档案尚未解锁</div>
      <h3 v-if="object && current.length" class="section">相关作品</h3>
    </template>
    <template v-else>
      <Cover class="panorama" :source="book.cover" />
      <div class="section stack">
        <div class="row">
          <div>
            <h1>{{ book.title }}</h1>
            <router-link class="muted" :to="'/profile/' + book.authorId"
              >{{ book.author }}{{ book.sample ? ' · 独立样章' : '' }}</router-link
            >
          </div>
          <button class="subtle" @click="follow('world', id)">
            {{ following('world', id) ? '已关注' : '关注世界' }}
          </button>
        </div>
        <div v-if="book.fandoms?.length" class="related">
          <router-link v-for="name in book.fandoms" :key="name" :to="circleLink(name)"
            >{{ name }} ›</router-link
          >
        </div>
        <router-link v-if="chapters.length" :to="readLink(book, at)" class="row resume">
          <BookOpen /><span class="spacer"
            >{{ chapters.some((c) => c.read) ? '继续阅读' : '开始阅读' }}&emsp;{{
              chapters.find((ch) => ch.id === at)?.title
            }}</span
          ><ChevronRight />
        </router-link>
      </div>
      <nav class="line-tabs section">
        <button v-for="t in tabs" :key="t" :aria-pressed="tab === t" @click="switchTab(t)">{{ t }}</button>
      </nav>
      <section v-if="tab === '原作'">
        <div v-for="(ch, i) in chapters" :key="ch.id" class="listing row">
          <router-link class="row spacer" :to="readLink(book, ch.id)"
            ><span>{{ i + 1 }}&emsp;{{ ch.title || '未读章节' }}</span
            ><Check v-if="ch.read"
          /></router-link>
          <router-link
            v-if="branches[ch.id]"
            class="link"
            :to="{ path: route.path, query: { tab: '二创', parent: id, v: book.version, chapter: ch.id } }"
            >{{ branches[ch.id] }} 篇二创 ›</router-link
          >
        </div>
      </section>
      <section v-if="tab === '档案'" class="section stack">
        <template v-if="picked.length">
          <h3><Users /> 人物</h3>
          <router-link v-for="o in picked" :key="o.id" class="row entry" :to="'/world/' + id + '/' + o.id">
            <div>
              <strong>{{ o.name }}</strong
              ><small>{{ o.text }}</small>
            </div>
            <ChevronRight />
          </router-link>
        </template>
        <template v-if="archive.objects.some((o) => o.kind === 'place') || (archive.map && !options.pure)">
          <h3 id="places"><MapPinned /> 地点</h3>
          <Atlas
            v-if="archive.map && !options.pure"
            @vue:mounted="focusMap"
            :key="JSON.stringify([archive.map, archive.objects.filter((o) => o.kind === 'place')])"
            :archive="archive"
            @select="selectObject(id, $event)"
          />
          <div class="related">
            <router-link
              v-for="place in archive.objects.filter((o) => o.kind === 'place')"
              :key="place.id"
              :to="'/world/' + id + '/' + place.id"
              >{{ place.name }} ›</router-link
            >
          </div>
        </template>
        <template v-if="events.length">
          <h3><Clock3 /> 时间线</h3>
          <router-link v-for="o in events" :key="o.id" :to="'/world/' + id + '/' + o.id" class="row entry"
            ><span>{{ o.name }}</span
            ><small>{{ chapters.find((c) => c.id === o.at)?.title }}</small></router-link
          >
        </template>
        <router-link
          v-for="o in archive.objects.filter((o) => o.kind === 'concept')"
          :key="o.id"
          :to="'/world/' + id + '/' + o.id"
          >{{ o.name }} ›</router-link
        >
        <p v-if="!archive.objects.length && (!archive.map || options.pure)" class="muted">
          继续阅读后，可在这里查看已公开的设定。
        </p>
        <button class="quiet" v-if="book.policy.tavern" @click="download('lore')">导出已读世界书</button>
      </section>
      <section v-if="tab === '二创'" class="section stack">
        <button v-if="route.query.parent" @click="switchTab('二创')" class="row">
          只看这条分支 <span class="link">全部二创 ›</span>
        </button>
        <details v-if="stories.length && !route.query.parent">
          <summary>
            筛选二创
            <small>{{
              [group && '已选人物', filter, kinds[form], modes[perspective]].filter(Boolean).join(' · ')
            }}</small>
          </summary>
          <div class="pair">
            <select v-model="group" aria-label="按人物">
              <option value="">全部人物</option>
              <option v-for="o in picked" :key="o.id" :value="o.id">{{ o.name }}</option>
            </select>
            <select v-model="filter" aria-label="按标签">
              <option value="">全部标签</option>
              <option v-for="t in new Set(stories.flatMap((c) => c.tags))" :key="t">{{ t }}</option>
            </select>
            <select v-if="stories.length" v-model="form" aria-label="按体裁">
              <option value="">全部体裁</option>
              <option v-for="k in new Set(stories.map((c) => c.kind))" :value="k" :key="k">
                {{ kinds[k] }}
              </option>
            </select>
            <select v-if="stories.length" v-model="perspective" aria-label="按视角与写法">
              <option value="">全部视角与写法</option>
              <option v-for="k in new Set(stories.map((c) => c.mode))" :value="k" :key="k">
                {{ modes[k] }}
              </option>
            </select>
            <select v-if="lists.length" v-model="collection" aria-label="按合集">
              <option value="">全部合集</option>
              <option v-for="l in lists" :value="l.id" :key="l.id">{{ l.title }}</option>
            </select>
          </div>
        </details>
        <button v-if="filter" class="link" @click="follow('tag', filter)">
          {{ following('tag', filter) ? '已关注' : '关注' }} #{{ filter }}
        </button>
      </section>
      <section v-if="tab === '精选'" class="curated">
        <div v-if="spotlightEntities.length" class="section spotlight">
          <small class="muted">世界风物</small>
          <div class="related">
            <router-link v-for="item in spotlightEntities" :key="item.id" :to="'/world/' + id + '/' + item.id"
              >{{ item.name }} ›</router-link
            >
          </div>
        </div>
        <div v-if="featuredWorks.length" class="section curated-head">
          <small class="muted">作者精选</small>
        </div>
        <Feature v-for="item in featuredWorks" :key="'f-' + item.id" :item="item" inside />
        <div v-if="featuredWorks.length && curatedRest.length" class="section curated-head">
          <small class="muted">世界动态</small>
        </div>
        <Feature v-for="item in curatedRest" :key="item.id" :item="item" inside />
        <p v-if="!creations.length" class="empty">这里还没有可读的作品</p>
      </section>
      <div class="section row" v-if="tab === '讨论'">
        <button class="subtle" @click="write({ world: id, kind: 'discussion' })">写讨论</button
        ><button v-if="book.policy.fork" @click="write({ world: id, kind: 'prompt' })">出个命题</button>
      </div>
    </template>
    <template v-if="object || (!route.params.object && !['原作', '档案', '精选'].includes(tab))">
      <Feature v-for="item in current" :key="item.id" :item="item" inside />
      <p v-if="!current.length && !object" class="empty">这里还没有可读的作品</p>
    </template>
  </main>
  <div v-else class="empty">世界尚未公开或已被屏蔽。</div>
</template>
<style scoped>
.panorama {
  width: 100%;
  aspect-ratio: 2.15;
}
.world .row > .subtle {
  white-space: nowrap;
  flex-shrink: 0;
}
.world .row > div:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.passage {
  padding-left: 12px;
  border-left: 2px solid var(--border);
  font: 16px/1.85 var(--font-display);
}
.passage small {
  display: block;
  color: var(--accent);
  font: 14px/2 var(--font-interface);
}
.world h1 {
  text-wrap: balance;
  font: 650 27px/1.5 var(--font-display);
}
.world .line-tabs {
  justify-content: space-between;
  gap: 14px;
}
.resume {
  color: var(--text-primary);
  font-size: 14px;
  background: var(--surface-workbench-muted);
  border-radius: var(--control-radius);
  padding: 12px;
}
.entry {
  min-height: 44px;
  border-bottom: 1px solid var(--hairline-soft);
  padding-bottom: 12px;
}
.entry small {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.world h3 svg {
  margin-right: 6px;
  color: var(--text-secondary);
}
.folder {
  font: 16px/1.9 var(--font-body);
  padding-block: 22px;
  border-bottom: 1px solid var(--hairline-soft);
}
.folder p {
  white-space: pre-line;
}
.choosing + .related {
  display: none;
}
.related {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 20px;
}
.related a {
  display: flex;
  align-items: center;
  color: var(--accent);
  min-height: 44px;
  font-size: 14px;
}
</style>
