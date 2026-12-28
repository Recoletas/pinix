<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { authorship, kinds } from '../../../community/content.mjs'
import { menu } from '../shell/runtime/navigation'
import { react } from '../shell/runtime/actions'
import { reacted, temporary, preview, data, myPreferences, sessionScope } from '../shell/runtime/scope'
import { startReading, selection, classicalSelection } from './public/readingChannels'
import { issueVisit } from './public/readingStudy'
import BookCover from '../shell/ui/BookCover.vue'
import Cover from '../shell/ui/Cover.vue'
import { nextCover, turnIssue } from '../../../community/readingPicks.mjs'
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
const suggestions = computed(() => storyIdeas(data.value.feed, myPreferences.value))

const offset = ref(0)
const selected = ref('')
const shown = new Set()
watch(() => JSON.stringify([myPreferences.value.paused, myPreferences.value.trail]), () => {
  shown.clear()
  selected.value = ''
  offset.value = 0
})
const pool = computed(() => props.items.length
    ? props.items
    : props.current && !classicalSelection(props.current)
      ? [props.current]
      : [])
// A reader browsing covers has not rated a book. Keep this local to the
// current issue and keep a partially read book in its own continue row.
const front = computed(() => {
  const index = pool.value.findIndex(w => w.id === selected.value)
  const ordered = index > 0 ? [...pool.value.slice(index), ...pool.value.slice(0, index)] : pool.value
  const rows = ordered.filter((w, i) => !i || w.id !== props.current?.id)
  return turnIssue(rows, offset.value, props.limit).map((work, i) => {
    const pick = selection(work)
    const { link, action } = startReading(work)
    const origin = work.fandoms.join(' × ') || (work.id !== work.world ? work.worldTitle : '')
    const credit = work.ai !== 'human' ? authorship[work.ai] : ''
    const category =
      pick?.category || (work.kind === 'world' ? (work.complete ? '完结' : '连载') : kinds[work.kind])
    return {
      work,
      action,
      link: { ...link, state: { issueLead: i === 0 && work.id !== props.current?.id } },
      image:
        i === 0 ? work.cover || pick?.image || work.thumbnail : work.thumbnail || work.cover || pick?.image,
      byline: i
        ? origin || (work.sample && work.ai === 'human' ? work.author : category)
        : [work.author, origin || category, credit].filter(Boolean).join(' · '),
      credit,
      quote: pick?.quote || work.excerpt,
    }
  })
})
const lead = computed(() => front.value[0])
const nextPick = computed(() => nextCover(
  pool.value.filter(w => w.id !== props.current?.id), lead.value?.work, shown, temporary.value,
))
function nextBook() {
  const { book, reset } = nextPick.value
  if (reset) shown.clear()
  shown.add(lead.value.work.version)
  selected.value = book.id
  offset.value = 0
}
const resume = computed(
  () => props.current && props.current.id !== lead.value?.work.id && startReading(props.current),
)
const rest = computed(() => front.value.slice(1))
const picks = computed(() => rest.value.slice(0, 3))
const grouped = computed(() =>
  picks.value.length > 1 && picks.value.every((p) => p.credit === picks.value[0].credit)
    ? picks.value[0].credit
    : '',
)
const classics = computed(() => data.value.feed.some(classicalSelection))
onMounted(issueVisit)
</script>

<template>
  <section class="front" aria-label="推荐阅读">
    <article v-if="lead" class="lead">
      <router-link :to="lead.link" class="feature-main" :aria-label="'读《' + lead.work.title + '》'">
        <Cover :source="lead.image" loading="eager" fetchpriority="high" />
        <div class="intro">
          <small>{{ lead.byline }}</small>
          <h1 aria-live="polite">{{ lead.work.title }}</h1>
          <p v-if="lead.quote && lead.quote.length <= 36">
            <span v-for="(part, i) in lead.quote.split(/(?<=[。？！])/u)" :key="i">{{ part }}</span>
          </p>
          <p v-else-if="lead.quote">{{ lead.quote }}</p>
          <span><InkIcon name="book-open" />{{ lead.action }}</span>
        </div>
      </router-link>
      <div class="controls" v-if="!temporary || nextPick">
        <button
          v-if="!preview && !temporary"
          :aria-label="'收藏《' + lead.work.title + '》'"
          :aria-pressed="reacted('save', lead.work.id)"
          @click="react('save', lead.work.id)"
        >
          <InkIcon name="bookmark-fill" v-if="reacted('save', lead.work.id)" /><InkIcon
            name="bookmark"
            v-else
          />
        </button>
        <button v-if="nextPick" aria-label="换一本推荐" class="next" @click="nextBook">
          <InkIcon name="arrows-clockwise" /><span>换一本</span>
        </button>
        <button v-if="!temporary" :aria-label="'更多关于《' + lead.work.title + '》'" @click="menu(lead.work)">
          <InkIcon name="dots-three" />
        </button>
      </div>
    </article>
    <button v-if="!temporary && lead?.work.reason" class="reason" @click="menu(lead.work)">
      <span>{{ lead.work.reason }}</span>
      <InkIcon name="sliders-horizontal" />
    </button>
    <router-link v-if="resume" class="resume" :to="resume.link">
      <InkIcon name="book-bookmark" />
      <b>{{ current.title }}</b>
      <span>继续读</span><InkIcon name="caret-right" />
    </router-link>
    <DeviceShelf v-if="checkShelf" ref="device" @items="books" @unavailable="empty = false" />
    <div v-if="checkShelf && empty" class="intro-import">
      <button class="choose" @click="device.choose()">
        <InkIcon name="file-text" />导入 TXT
        <small>在书里查人物和前文</small>
      </button>
      <button aria-label="不再提示导入" class="dismiss" @click="dismiss"><InkIcon name="x" /></button>
    </div>
    <template v-if="rest.length">
      <header>
        <h2>
          {{ picks.every(({ work }) => work.chapters.length === 1) ? '短篇精选' : '选读作品' }}
          <small v-if="grouped">均为{{ grouped }}</small>
        </h2>
        <button v-if="rest.length > 3" @click="offset++"><InkIcon name="arrows-clockwise" />换一组</button>
      </header>
      <div class="picks" :class="{ duo: picks.length === 2 }">
        <div v-for="{ work, image, link, byline, credit } of picks" :key="work.id" class="pick">
          <router-link :to="link" :aria-label="'读《' + work.title + '》'">
            <BookCover :source="image" :title="work.title" />
            <b>{{ work.title }}</b>
          </router-link>
          <div class="signature">
            <small>
              <span>{{ byline }}</span>
              <span v-if="credit && !grouped">{{ credit }}</span>
            </small>
            <button v-if="!temporary" :aria-label="'更多关于《' + work.title + '》'" @click="menu(work)">
              <InkIcon name="dots-three" />
            </button>
          </div>
        </div>
      </div>
    </template>
    <template v-if="!temporary && !myPreferences.hideGenerated">
      <Tonight v-if="composing" v-bind="suggestions" :key="sessionScope()" @close="composing = false" />
      <button v-else class="tonight" @click="composing = true">
        <b>{{ suggestions.ideas[0]?.text || '今晚想读什么？' }}</b>
        <span>定制短篇</span>
        <InkIcon name="arrow-up-right" />
      </button>
    </template>
    <header v-if="rest.length > 3">
      <h2>翻开一句</h2>
      <router-link to="/search?tab=作品">找书<InkIcon name="caret-right" /></router-link>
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
.picks .jacket:not(:has(img)) + b {
  display: none;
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
  border-radius: 4px;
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
.reason {
  display: flex;
  width: 100%;
  gap: 12px;
  padding: 0;
  border-bottom: 1px solid var(--hairline-soft);
  font-size: 13px;
  color: var(--text-secondary);
}
.reason span {
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.reason svg { flex: none; width: 16px; height: 16px; }
.lead {
  position: relative;
  margin-inline: calc(-1 * var(--gutter));
  background: var(--bg-secondary);
}
.feature-main {
  overflow: hidden;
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
  background: linear-gradient(180deg, #111218c0, transparent 34%, #1d191762 50%, #141211dc 88%, #121212eb);
}
.feature-main:has(
  img:is([data-print='tomorrow.webp'], [data-print='ascension.webp'], [data-print='table.webp'])
) {
  /* Keep the cover focal point and leave the first row of actions clear of the dock. */
  padding-top: calc(
    clamp(164px, min(57vw, 30svh - var(--safe-top) - var(--safe-bottom)), 262px) + var(--safe-top)
  );
}
.feature-main:has(img[data-print='tomorrow.webp'])::after {
  background: linear-gradient(#0d1c319c, transparent 24% 43%, #0b2035ba 74%, #0b1b29fa);
}
.feature-main:has(img[data-print='table.webp'])::after {
  background: linear-gradient(#260d068f, transparent 22% 45%, #341608bb 73%, #210d04ed);
}
.feature-main:has(img[data-print='ascension.webp'])::after {
  background:
    linear-gradient(#251607b5, transparent 24% 42%, #1a191cba 72%, #19191aea),
    radial-gradient(ellipse 82% 29% at left 61%, #211a1694, transparent);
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
  min-height: calc(clamp(340px, 78vw + 62px, 410px) + var(--safe-top));
  padding-top: calc(139px + var(--safe-top));
}
.feature-main:active {
  opacity: 0.9;
}
.intro {
  min-width: 0;
}
.feature-main:has(img) .intro :is(h1, p, small) {
  text-shadow: 0 1px 4px #1116;
}
.intro small {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: inherit;
  opacity: 0.9;
}
.intro h1 {
  font: 760 clamp(27px, 8.7vw, 40px) / 1.32 var(--book-type);
  letter-spacing: 0.035em;
  margin: 5px 0;
  text-wrap: pretty;
}
.intro p,
.passage p {
  font: 500 clamp(15px, 4vw, 18px) / 1.68 var(--prose);
  white-space: pre-line;
  text-wrap: pretty;
  line-break: strict;
  text-spacing-trim: trim-start;
}
.intro p span {
  display: inline-block;
  max-width: 100%;
  text-wrap: balance;
  vertical-align: top;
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
.intro > span {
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
.feature-main:has(img) .intro > span {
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
  padding: 0;
  min-width: 44px;
  min-height: 44px;
}
.lead:has(img) .controls button {
  backdrop-filter: blur(10px);
  background: #16181e45;
}
.controls .next {
  border-radius: 23px;
  margin-left: auto;
  gap: 5px;
  font-size: 13px;
}
.controls .next svg { width: 17px; height: 17px; }
.next span { margin-right: 12px; }
.next svg { margin-left: 12px; }
@media (max-width: 374px) {
  .controls:has(button:nth-child(3)) .next span { display: none; }
  .controls:has(button:nth-child(3)) .next svg { margin-left: 0; }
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
  padding-inline: 0;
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
  min-height: 42px;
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
  padding-top: 4px;
  min-width: 0;
  font: 12px/1.45 var(--font-interface);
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
