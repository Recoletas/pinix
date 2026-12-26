<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { authorship, kinds } from '../../../community/content.mjs'
import { menu } from '../shell/runtime/navigation'
import { react } from '../shell/runtime/actions'
import { reacted, temporary, preview, data, myPreferences, sessionScope } from '../shell/runtime/scope'
import { startReading, selection } from './public/readingChannels'
import { issueVisit } from './public/readingStudy'
import BookCover from '../shell/ui/BookCover.vue'
import Cover from '../shell/ui/Cover.vue'
import { turnIssue } from '../../../community/readingPicks.mjs'
import { storyIdeas } from '../../../community/storyIdeas.mjs'

const Tonight = defineAsyncComponent(() => import('./Tonight.vue'))
const composing = ref(false)
const ideas = computed(() => storyIdeas(data.value.feed, myPreferences.value))

const props = defineProps({ items: Array, current: Object, limit: Number })
const offset = ref(0)
const front = computed(() => {
  const pool = props.items.length ? props.items : props.current ? [props.current] : []
  return turnIssue(pool, offset.value, props.limit)
    .map((work, i) => {
      const pick = selection(work)
      const { link, action } = startReading(work)
      const origin = work.fandoms.join(' × ') || (work.id !== work.world ? work.worldTitle : '')
      const credit = work.ai !== 'human' ? authorship[work.ai] : ''
      const category =
        pick?.category || (work.kind === 'world' ? (work.complete ? '完结' : '连载') : kinds[work.kind])
      return {
        work,
        action,
        link: { ...link, state: { issueLead: i === 0 && work !== props.current } },
        image:
          i === 0
            ? work.cover || pick?.image || work.thumbnail
            : work.thumbnail || work.cover || pick?.image,
        byline: i
          ? origin || (work.sample && work.ai === 'human' ? work.author : category)
          : [!pick?.premiere && work.author, origin || category, credit].filter(Boolean).join(' · '),
        credit,
        quote: pick?.quote || work.excerpt,
      }
    })
})
const lead = computed(() => front.value[0])
const resume = computed(
  () => props.current && props.current !== lead.value?.work && startReading(props.current),
)
const rest = computed(() => front.value.slice(1))
function rotate() {
  offset.value++
  window.scrollTo({ top: 0, behavior: 'instant' })
}
onMounted(issueVisit)
</script>

<template>
  <section class="front" aria-label="推荐阅读">
    <article v-if="lead" class="lead">
      <router-link :to="lead.link" class="feature-main" :aria-label="'读《' + lead.work.title + '》'">
        <Cover :source="lead.image" loading="eager" fetchpriority="high" />
        <div class="intro">
          <small>{{ lead.byline }}</small>
          <h1>{{ lead.work.title }}</h1>
          <p v-if="lead.quote">{{ lead.quote }}</p>
          <span><InkIcon name="book-open" />{{ lead.action }}</span>
        </div>
      </router-link>
      <div class="controls" v-if="!temporary">
        <button
          v-if="!preview"
          :aria-label="'收藏《' + lead.work.title + '》'"
          :aria-pressed="reacted('save', lead.work.id)"
          @click="react('save', lead.work.id)"
        >
          <InkIcon name="bookmark-fill" v-if="reacted('save', lead.work.id)" /><InkIcon
            name="bookmark"
            v-else
          />
        </button>
        <button :aria-label="'更多关于《' + lead.work.title + '》'" @click="menu(lead.work)">
          <InkIcon name="dots-three" />
        </button>
      </div>
    </article>
    <button v-if="lead?.work.reason && !temporary" class="why" @click="menu(lead.work, 'taste')">
      <span>{{ lead.work.reason }}</span
      ><InkIcon name="sliders-horizontal" />
    </button>
    <router-link v-if="resume" class="resume" :to="resume.link">
      <InkIcon name="book-bookmark" />
      <b>{{ current.title }}</b>
      <span>{{ resume.action }}</span
      ><InkIcon name="caret-right" />
    </router-link>
    <template v-if="!temporary && !myPreferences.hideGenerated">
      <Tonight v-if="composing" :ideas="ideas" :key="sessionScope()" @close="composing = false" />
      <button v-else class="tonight" @click="composing = true">
        <b>{{ ideas[0]?.text || '今晚想读什么？' }}</b>
        <span>定制短篇</span>
        <InkIcon name="arrow-up-right" />
      </button>
    </template>
    <template v-if="rest.length">
      <header>
        <h2>
          {{ rest.slice(0, 3).every(({ work }) => work.chapters.length === 1) ? '短篇精选' : '选读作品' }}
        </h2>
        <button @click="rotate"><InkIcon name="arrows-clockwise" />{{ rest.length > 3 ? '换一批' : '换一篇' }}</button>
      </header>
      <div class="picks">
        <router-link
          v-for="{ work, image, link, byline, credit } of rest.slice(0, 3)"
          :key="work.id"
          :to="link"
          :aria-label="'读《' + work.title + '》'"
        >
          <BookCover :source="image" :title="work.title" />
          <b>{{ work.title }}</b>
          <small>
            <span>{{ byline }}</span>
            <span v-if="credit">{{ credit }}</span>
          </small>
        </router-link>
      </div>
    </template>
    <header v-if="rest.length > 3">
      <h2>翻开一句</h2>
      <router-link to="/search?tab=书库">找书<InkIcon name="caret-right" /></router-link>
    </header>
    <article v-for="{ work, link, quote } of rest.slice(3)" :key="work.id" class="passage">
      <router-link :to="link" :aria-label="'读《' + work.title + '》'">
        <p v-if="quote">{{ quote }}</p>
        <span>{{ work.title }}</span>
      </router-link>
      <button v-if="!temporary" :aria-label="'更多关于《' + work.title + '》'" @click="menu(work)">
        <InkIcon name="dots-three" />
      </button>
    </article>
  </section>
</template>

<style scoped>
.front {
  padding: 0 var(--gutter) 14px;
}
.lead {
  position: relative;
  margin-inline: calc(-1 * var(--gutter));
  background: var(--bg-secondary);
}
.feature-main {
  overflow:hidden;
  display: flex;
  align-items: flex-end;
  position: relative;
  isolation: isolate;
  padding: calc(88px + var(--safe-top)) var(--gutter) 22px;
}
.feature-main img,
.feature-main:has(img)::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  object-fit: cover;
  object-position: center 46%;
  margin: 0;
  border-radius: 0;
}
.feature-main img[src$='/classic-snow.webp'] {
  object-position: center 97%;
}
.feature-main:has(img[data-print^='classic-'])::after {
  background:linear-gradient(180deg,#111218c0,transparent 34%,#1d191762 50%,#141211dc 88%, #121212eb);
}
.feature-main:has(img:is([data-print='tomorrow.webp'], [data-print='ascension.webp'], [data-print='table.webp'])) {
  padding-top: calc(clamp(196px, 57vw, 262px) + var(--safe-top));
}
.feature-main:has(img[data-print='tomorrow.webp'])::after {
  background: linear-gradient(#0d1c319c, transparent 24% 43%, #0b2035ba 74%, #0b1b29fa);
}
.feature-main:has(img[data-print='table.webp'])::after {
  background: linear-gradient(#260d068f, transparent 22% 45%, #341608bb 73%, #210d04ed);
}
.feature-main:has(img[data-print='ascension.webp'])::after {
  background: linear-gradient(#25160795, transparent 24% 42%, #1a191cba 72%, #19191aea);
}
.feature-main img[src$='/winter.webp'] {
  object-position: 14% 50%;
}
.feature-main:has(img)::after {
  content: '';
  background:
    linear-gradient(180deg, #0d101ad9, #10131c26 29%, #0b10164d 43%, #0a1019ce 82%, #0b101beb),
    linear-gradient(85deg, #080c15ba, #0b0e180d 93%);
}
.lead:has(img) {
  color: white;
  background: #19191a;
}
.feature-main:has(img) {
  min-height: calc(clamp(306px, 86vw, 410px) + var(--safe-top));
  padding-top: calc(139px + var(--safe-top));
}
.feature-main:active {
  opacity: 0.9;
}
.intro {
  min-width: 0;
}
.intro small {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: inherit;
  opacity: 0.9;
}
.intro h1 {
  font: 760 clamp(27px, 8.7vw, 40px)/1.32 var(--book-type);
  letter-spacing: 0.035em;
  margin: 5px 0;
  text-wrap: pretty;
}
.intro p,
.passage p {
  font: 500 clamp(15px, 4vw, 18px)/1.68 var(--prose);
  white-space: pre-line;
  text-wrap: pretty;
  line-break: strict;
  text-spacing-trim: trim-start;
}
.intro p {
  text-wrap: balance;
}
.intro p,
.intro h1,
.picks b,
.passage p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.intro p {
  -webkit-line-clamp: 3;
}
.feature-main:not(:has(img)) p {
  -webkit-line-clamp: 5;
  font-size: 19px;
  margin: 17px 0 6px;
}
.intro span {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin-top: 17px;
  background: var(--text-primary);
  color: var(--surface-workbench);
  border-radius: 24px;
  padding: 0 18px;
  height: 44px;
  font-weight: 560;
  font-size: 14px;
}
.feature-main:has(img) span {
  background: white;
  color: #131314;
  box-shadow: 0 2px 8px #1112;
}
.intro svg,
header svg {
  width: 17px;
  height: 17px;
}
.controls {
  display: flex;
  gap: 5px;
  position: absolute;
  bottom: 22px;
  inset-inline: calc(var(--gutter) + 130px) var(--gutter);
  justify-content: space-between;
  pointer-events: none;
}
.controls button {
  pointer-events: auto;
  border: 1px solid color-mix(in srgb, currentColor 37%, transparent);
  border-radius: 50%;
}
.lead:has(img) .controls button {
  backdrop-filter: blur(10px);
  background: #16181e45;
}
.controls button:only-child {
  margin-left: auto;
}
.tonight {
  display: flex;
  width: 100%;
  min-height: 58px;
  gap: 7px;
  font: 650 17px/1.5 var(--book-type);
  border-bottom: 1px solid var(--hairline-soft);
}
.tonight b {
  flex: 1;
  text-align: left;
  font-weight: 600;
  padding: 12px 0;
  text-wrap: pretty;
}
.tonight span {
  color: var(--text-secondary);
  font: 13px/1.5 var(--font-interface);
}
.tonight svg {
  width: 16px;
  height: 16px;
}
.why,
.resume {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
  min-height: 46px;
  border-bottom: 1px solid var(--hairline-soft);
}
.why span,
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
.why svg,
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
  margin: 9px 0 7px;
  min-height: 44px;
}
.front h2 {
  font: 760 clamp(20px, 5.4vw, 24px)/1.4 var(--book-type);
}
.front header a,
.front header button {
  color: var(--text-secondary);
  font-size: 13px;
  min-height: 44px;
  gap: 6px;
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
.picks a {
  display: grid;
  grid-template-rows: auto 1fr auto;
  align-items: start;
  min-width: 0;
}
.picks b {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 9px;
  text-wrap: balance;
  overflow-wrap: anywhere;
  font-size: 14px;
  line-height: 1.5;
  font-weight: 560;
}
.picks small span:first-child {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.picks small {
  display: flex;
  column-gap: 4px;
  min-width: 0;
  margin-top: 3px;
  font-size: 12px;
}
.picks small span + span {
  white-space: nowrap;
}
.passage {
  position: relative;
  padding: 15px 0;
  border-bottom: 1px solid var(--hairline-soft);
}
.passage a {
  display: block;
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
