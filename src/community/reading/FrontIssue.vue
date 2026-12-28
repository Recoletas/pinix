<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { isVisual } from '../../../community/fandoms.mjs'
import { authorship, kinds } from '../../../community/content.mjs'
import { menu } from '../shell/runtime/navigation'
import IssueCover from './IssueCover.vue'
import { temporary, data, myPreferences, sessionScope } from '../shell/runtime/scope'
import { startReading, selection, classicalSelection } from './public/readingChannels'
import { issueVisit } from './public/readingStudy'
import BookCover from '../shell/ui/BookCover.vue'
import Cover from '../shell/ui/Cover.vue'
import { turnIssue } from '../../../community/readingPicks.mjs'
import { sampleArt } from '../../../community/sampleArt.mjs'
import { storyIdeas } from '../../../community/storyIdeas.mjs'

const Tonight = defineAsyncComponent(() => import('./Tonight.vue'))
const DeviceShelf = defineAsyncComponent(() => import('./DeviceShelf.vue'))
const props = defineProps({ items: Array, current: Object, limit: Number })
const importKey = 'pinix.reading.importIntro'
const device = ref()
const dismissed = ref(!!localStorage.getItem(importKey))
const empty = ref()
const checkShelf = computed(() => !props.current && !temporary.value && !dismissed.value)
function dismiss() {
  dismissed.value = true
  localStorage.setItem(importKey, 'seen')
}
function books(rows) {
  empty.value = !rows.length
  if (!empty.value) dismiss()
}
const composing = ref(false)
const offset = ref(0)
// An in-progress book may sit in “继续读” instead of the display batch.
const suggestions = computed(() => storyIdeas(data.value.feed, myPreferences.value, undefined, offset.value))
const opener = computed(() => suggestions.value.ideas[0])
const backdrop = computed(() => sampleArt[opener.value.art || ({
  魔法: 'market', 一物两用: 'ascension', 寻踪: 'spring', 熟人间的默契: 'table',
})[opener.value.topic] || 'tomorrow'])
watch(() => JSON.stringify([myPreferences.value.paused, myPreferences.value.trail]), () => {
  offset.value = 0
})
const pool = computed(() => props.items.length ? props.items
  : props.current && !classicalSelection(props.current) ? [props.current] : [])
const issue = computed(() => turnIssue(pool.value, offset.value, !!temporary.value))
const curated = computed(() => issue.value.curated)
function card(work, featured) {
  const pick = selection(work)
  const { link, action } = startReading(work)
  const origin = work.fandoms.join(' × ') || (work.id !== work.world ? work.worldTitle : '')
  const credit = work.ai !== 'human' ? authorship[work.ai] : ''
  const category = pick?.category || (work.kind === 'world' ? (work.complete ? '完结' : '连载') : kinds[work.kind])
  return {
    work, action, credit,
    link: { ...link, state: { issueLead: featured && work.id !== props.current?.id } },
    image: featured ? work.cover || pick?.image || work.thumbnail : work.thumbnail || work.cover || pick?.image,
    byline: featured
      ? [work.author, work.source?.label || origin || category, credit].filter(Boolean).join(' · ')
      : origin || (work.sample && work.ai === 'human' ? work.author : category),
    quote: pick?.quote || (featured && work.excerpt?.trim().match(/^.{6,30}?[。！？…]+[”’」』]?/u)?.[0]) || work.excerpt,
  }
}
const cards = computed(() => issue.value.highlights.map(w => card(w, true)))
const batch = computed(() => offset.value + ':' + cards.value.map(c => c.work.id).join(','))
const resume = computed(() => props.current && !issue.value.highlights.includes(props.current) && startReading(props.current))
const size = computed(() => curated.value ? 6 : 3)
const rest = computed(() => issue.value.shelf.slice(0, props.limit - cards.value.length).map(w => card(w, false)))
const picks = computed(() => rest.value.slice(0, size.value))
const emit = defineEmits(['more'])
function creditLine(work) {
  const topic = work.fandoms[0] || selection(work)?.category || work.tags[0]
  if (work.source && !work.complete) return topic + ' · ' + work.source.label
  const count = work.words >= 10000 ? Math.floor(work.words / 1000) / 10 + '万字' : work.words + '字'
  return topic?.length > 4 || !work.words ? topic : topic + ' · ' + count
}
const shelfTitle = computed(() => {
  if (curated.value) return '精选好书'
  if (picks.value.every(({ work }) => isVisual(work.kind))) return '插画与漫画'
  return picks.value.every(({ work }) => work.kind === 'world' && !work.source && work.chapters.length === 1)
    ? '短篇精选' : '选读作品'
})
const passages = computed(() => rest.value.slice(size.value))
const grouped = computed(() =>
  picks.value.length > 1 && picks.value.every((p) => p.credit === picks.value[0].credit)
    ? picks.value[0].credit
    : '',
)
const classics = computed(() => data.value.feed.some(classicalSelection))
onMounted(issueVisit)
</script>

<template>
  <section class="front" :class="{ curated }" aria-label="推荐阅读">
    <IssueCover v-if="cards.length" :key="batch" :cards="cards" :bound="curated" />
    <router-link v-if="resume" class="resume" :to="resume.link">
      <InkIcon name="book-bookmark" />
      <b>{{ current.title }}</b>
      <span>继续读</span><InkIcon name="caret-right" />
    </router-link>
    <DeviceShelf v-if="checkShelf" ref="device" @items="books" @unavailable="empty = false" />
    <nav v-if="curated" class="browse" aria-label="选书">
      <router-link to="/search?tab=作品">分类</router-link>
      <router-link to="/search?tab=同人">同人</router-link>
      <router-link to="/search?tab=图画">图画</router-link>
      <router-link to="/search?tab=完结">完结</router-link>
      <button v-if="checkShelf && empty" class="choose" @click="device.choose()">
        <InkIcon name="file-text" />导入
      </button>
      <router-link v-else to="/search?tab=古典选读">经典</router-link>
    </nav>
    <div v-else-if="checkShelf && empty" class="intro-import">
      <button class="choose" @click="device.choose()">
        <InkIcon name="file-text" />导入 TXT
        <small>在书里查人物和前文</small>
      </button>
      <button aria-label="不再提示导入" class="dismiss" @click="dismiss"><InkIcon name="x" /></button>
    </div>
    <template v-if="rest.length">
      <header>
        <h2>
          {{ shelfTitle }}
          <small v-if="grouped">均为{{ grouped }}</small>
        </h2>
        <button class="turn" @click="offset++"><InkIcon :key="offset" name="arrows-clockwise" />换一批</button>
      </header>
      <div :key="offset" class="picks" :class="{ duo: picks.length === 2, turned: offset }">
        <div v-for="({ work, image, link, byline, credit }, i) of picks" :key="work.id" class="pick" :style="{ '--i': i }">
          <router-link :to="link" :aria-label="'读《' + work.title + '》'">
            <BookCover :source="image" :title="work.title" />
            <b>{{ work.title }}</b>
          </router-link>
          <div class="signature">
            <small>
              <span>{{ curated ? creditLine(work) : byline }}</span>
              <span v-if="credit && !grouped">{{ credit }}</span>
            </small>
            <button v-if="!temporary && !curated" :aria-label="'更多关于《' + work.title + '》'" @click="menu(work)">
              <InkIcon name="dots-three" />
            </button>
          </div>
        </div>
      </div>
    </template>
    <template v-if="!temporary && !myPreferences.hideGenerated">
      <Tonight v-if="composing" v-bind="suggestions" :key="sessionScope()" @close="composing = false" />
      <button v-else class="tonight" @click="composing = true">
        <Cover :source="backdrop" loading="lazy" />
        <b>{{ opener.text }}</b>
        <span>定制短篇<InkIcon name="arrow-right" /></span>
      </button>
    </template>
    <header v-if="passages.length">
      <h2>更多作品</h2>
      <router-link to="/search?tab=作品">找书<InkIcon name="caret-right" /></router-link>
    </header>
    <article v-for="{ work, link, quote, image } of passages" :key="work.id" class="passage">
      <router-link :to="link" :aria-label="'读《' + work.title + '》'">
        <template v-if="curated">
          <BookCover :source="image" :title="work.title" />
          <div>
            <strong>{{ work.title }}</strong>
            <p>{{ quote }}</p>
            <span>{{ work.author }} · {{ work.fandoms[0] || selection(work)?.category || work.tags[0] }}</span>
          </div>
        </template>
        <template v-else-if="quote">
          <p>{{ quote }}</p>
          <span>{{ work.title }}</span>
        </template>
        <template v-else>
          <Cover v-if="image" :source="image" loading="lazy" />
          <p>{{ work.title }}</p>
          <span>{{ work.author }} · {{ kinds[work.kind] }}</span>
        </template>
      </router-link>
      <button v-if="!temporary && !curated" :aria-label="'更多关于《' + work.title + '》'" @click="menu(work)">
        <InkIcon name="dots-three" />
      </button>
    </article>
    <button v-if="rest.length < issue.shelf.length" class="listing quiet" @click="emit('more')">继续浏览</button>
    <router-link v-if="classics" class="classics" to="/search?tab=古典选读"
      >古典选读<InkIcon name="caret-right"
    /></router-link>
  </section>
</template>

<style scoped>
.intro-import,
.choose,
.classics {
  display: flex;
  align-items: center;
  gap: 12px;
}
.intro-import {
  border-bottom: 1px solid var(--hairline-soft);
  min-height: 50px;
}
.intro-import button {
  padding: 0;
  text-align: left;
}
.intro-import .choose {
  flex: 1;
  justify-content: flex-start;
  min-height: 48px;
  font: 560 15px/1.45 var(--font-interface);
  letter-spacing: 0.01em;
}
.intro-import .choose svg {
  width: 18px;
  height: 18px;
  flex: none;
}
.choose small,
.front h2 small {
  display: block;
  font: 13px/1.5 var(--font-interface);
  letter-spacing: 0;
  color: var(--text-secondary);
}
.front h2 small {
  display: inline-block;
  margin-left: 9px;
  font-size: 12px;
}
.intro-import .dismiss {
  min-height: 48px;
  width: 48px;
  color: var(--text-secondary);
  margin-right: -11px;
}
.dismiss svg,
.classics svg {
  height: 16px;
  width: 16px;
}
.picks.duo {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.picks.duo b {
  font-size: 16px;
}
.picks.duo .jacket {
  aspect-ratio: 1 / 1.1;
  border-radius: 5px 8px 8px 5px;
}
@media (max-width: 355px) {
  .intro-import,
  .intro-import .choose {
    gap: 6px;
  }
  .choose small {
    font-size: 12px;
  }
  .picks.duo {
    gap: 12px;
  }
  .picks.duo b {
    font-size: 14px;
  }
}
.classics {
  min-height: 48px;
  justify-content: space-between;
  font: 650 18px/1.5 var(--book-type);
  border-bottom: 1px solid var(--hairline-soft);
}

.front {
  padding: 0 var(--gutter) 14px;
}
.browse {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--hairline-soft);
}
.browse a, .browse button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0;
  min-width: 44px;
  min-height: 46px;
  font: 550 14px/1 var(--font-interface);
}
.browse svg { width: 16px; height: 16px; }
.curated header { margin: 2px 0; }
.curated .picks { gap: 12px clamp(14px, 5.6vw, 24px); padding-bottom: 14px; margin: 0; }
.curated .pick .jacket { aspect-ratio: .74; }
.curated .pick .jacket :deep(img) { object-position: 50% 20%; }
.curated .pick b { font-size: 14px; line-height: 1.32; text-wrap: balance; margin-top: 6px; }
.curated .signature { min-height: 0; margin-top: 1px; }
.curated .signature small { padding: 0; font-size: 11px; }
.curated .passage a { display: grid; grid-template-columns: 70px minmax(0,1fr); gap: 14px; }
.curated .passage :deep(img) { float: none; width: 100%; height: 100%; margin: 0; }
.curated .passage strong { display: block; font-size: 16px; line-height: 1.45; }
.curated .passage p { margin-top: 4px; font: 14px/1.6 var(--prose); }
.curated .passage div > span { font-size: 12px; padding: 6px 0 0; }
.picks b, .passage p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.passage p { font: 500 clamp(15px, 4vw, 18px)/1.68 var(--prose); }
@media (prefers-reduced-motion: no-preference) {
  .turned .pick, .front:has(.turned) :deep(.lead .van-swipe) {
    animation: turn-in 320ms var(--ease-paper) calc(var(--i, 0) * 23ms) backwards;
  }
  .front:has(.turned) .turn svg { animation: turn-icon 450ms var(--ease-paper); }
  @keyframes turn-in { from { opacity: .15; transform: translateY(7px); } }
  @keyframes turn-icon { from { transform: rotate(-240deg); } }
}
.front .tonight {
  isolation: isolate;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 13px;
  width: 100%;
  min-height: 136px;
  padding: 18px;
  margin: 18px 0 12px;
  background: var(--paper-fold);
  border-radius: 10px;
  text-align: left;
}
.tonight img {
  position: absolute;
  z-index: -1;
  inset: 0 0 0 auto;
  width: 60%;
  height: 100%;
  object-fit: cover;
  mask-image: linear-gradient(to right, transparent, #0002 30%, #000 78%);
}
.tonight b {
  max-width: 72%;
  text-wrap: pretty;
  font: 660 clamp(16px, 4.45vw, 20px)/1.62 var(--book-type);
  letter-spacing: .03em;
}
.tonight span {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  border-radius: 26px;
  padding: 0 14px;
  height: 33px;
  background: var(--text-primary);
  color: var(--surface-workbench);
  font: 540 13px/1 var(--font-interface);
}
.tonight svg { width: 16px; height: 16px; transition: translate var(--ink-press); }
.tonight:active svg { translate: 3px; }
.resume {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
  min-height: 48px;
  border-bottom: 1px solid var(--hairline-soft);
}
.resume b {
  text-align: left;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.resume b {
  font-size: 15px;
  font-weight: 550;
  color: var(--text-primary);
}
.resume svg {
  width: 17px;
  height: 17px;
}
.front header,
.front header a {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.front header {
  margin: 8px 0 7px;
  min-height: 48px;
}
.front h2 {
  font: 760 clamp(20px, 5.4vw, 24px) / 1.4 var(--book-type);
}
.front header a,
.front header button {
  color: var(--text-secondary);
  font-size: 13px;
  min-height: 48px;
  gap: 6px;
  padding: 0;
}
.picks {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(12px, 3.6vw, 18px);
  padding-bottom: 20px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--hairline-soft);
}
.front header svg {
  width: 15px;
  height: 15px;
}
.pick {
  display: flex;
  min-width: 0;
  flex-direction: column;
}
.picks a {
  display: grid;
  grid-template-rows: auto auto;
  align-items: start;
  min-width: 0;
}
.picks b {
  margin-top: 9px;
  text-wrap: balance;
  overflow-wrap: anywhere;
  font-size: clamp(13px, 3.34vw, 14px);
  line-height: 1.5;
  font-weight: 560;
}
.signature {
  display: flex;
  margin-top: auto;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  min-height: 32px;
}
.signature button {
  width: 44px;
  min-height: 44px;
  flex: none;
  margin-right: -9px;
  color: var(--text-secondary);
}
.signature span {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.signature small {
  align-self: flex-start;
  padding-top: 9px;
  min-width: 0;
  font: 12px/1.45 var(--font-interface);
}
.passage {
  position: relative;
  padding: 15px 0;
  border-bottom: 1px solid var(--hairline-soft);
}
.passage a {
  display: flow-root;
}
.passage img {
  float: left;
  width: 64px;
  height: 64px;
  margin-right: 12px;
  border-radius: 5px;
  object-fit: cover;
}
.passage span {
  display: block;
  font-size: 13px;
  color: var(--text-secondary);
  padding: 7px 44px 0 0;
}
.passage button {
  position: absolute;
  right: -8px;
  bottom: 5px;
  color: var(--text-secondary);
}
</style>
