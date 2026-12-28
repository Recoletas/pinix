<script setup>
import { computed, ref } from 'vue'
import { circleLink } from '../../../community/fandoms.mjs'
import { authorship, kinds } from '../../../community/content.mjs'
import { readLink } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import { selection, startReading } from '../reading/public/readingChannels'
import { worldDirectory } from '../../services/community/worldDirectory'
import { passageLink, sourceLabel } from './worldScene'
import WorldCast from './WorldCast.vue'
import { worldComposition } from '../../services/community/worldComposition'
import WorldFocus from './WorldFocus.vue'
import Cover from '../shell/ui/Cover.vue'
import InkIcon from '../shell/ui/InkIcon.vue'

const props = defineProps({ book: Object, moment: Object, archive: Object, graph: Object, memory: Object })
defineEmits(['directory', 'pick', 'map', 'chart', 'gallery'])
const focus = ref()
const plan = computed(() => worldComposition(props.archive, props.moment, props.graph, options.pure))
const guide = computed(() => worldDirectory(props.book, props.archive))
const reading = computed(() => startReading(props.book))
const front = computed(() => props.book.cover || selection(props.book)?.image)
const note = computed(() => (props.book.ai !== 'human' ? authorship[props.book.ai] : props.book.setting))
const source = computed(() => {
  const m = props.moment
  return m?.chapter && passageLink(props.book, m.chapter.id, m.paragraph)
})
const response = computed(() => props.moment?.response)
defineExpose({ back: () => focus.value?.back(), reset: () => focus.value?.reset() })
</script>
<template>
  <article class="moment">
    <header class="frontispiece" :class="book.source?.worldArchive ? 'bound' : plan.primary ? 'portrait' : 'opening'">
      <div v-if="front && !options.pure" class="art">
        <Cover :source="front" loading="eager" />
      </div>
      <div class="title">
        <small v-if="book.setting && !plan.primary && book.ai !== 'human'" class="place">{{ book.setting }}</small>
        <h2>{{ book.title }}</h2>
        <small>
          <router-link :to="'/profile/' + book.authorId">{{ book.author }}</router-link>
          <span v-if="note">{{ note }}</span>
        </small>
      </div>
      <div class="reading-actions">
        <router-link :to="reading.link"><InkIcon name="book-open" />{{ reading.action }}</router-link>
        <button v-if="book.chapters.length > 1" @click="$emit('directory')"><InkIcon name="list-bullets" />目录</button>
      </div>
    </header>
    <WorldFocus
      v-if="plan.primary"
      ref="focus"
      :plan="plan"
      :guide="guide"
      :archive="archive"
      :book="book"
      :moment="moment"
      :memory="memory"
      :graph="graph"
      @pick="$emit('pick', $event)"
      @chart="$emit('chart', $event)"
      @map="$emit('map', $event)"
      @gallery="$emit('gallery', $event)"
    />
    <section v-if="source && (!plan.primary || response)" class="at-source">
      <router-link class="quote" :to="source">
        {{ moment.text }}
        <small>{{ sourceLabel(moment.chapter, moment.paragraph) }}<InkIcon name="arrow-up-right" /></small>
      </router-link>
    </section>
    <section v-else-if="!plan.primary && book.excerpt" class="at-source">
      <router-link v-if="book.source?.opening" class="quote" :to="reading.link">{{ book.source.opening }}</router-link>
      <p v-else class="quote">{{ book.excerpt }}</p>
    </section>
    <template v-if="!plan.primary">
      <WorldCast brief :cast="guide.cast" @pick="$emit('pick', plan.byId.get($event))" />
      <button v-for="o in guide.places" :key="o.id" class="circle" @click="$emit('pick', o)">
        <InkIcon name="map-pin" />{{ o.name }}<InkIcon name="caret-right" />
      </button>
    </template>
    <router-link v-if="response" class="response" :to="readLink(response)">
      <Cover :source="response.thumbnail || response.cover" />
      <span class="spacer">
        <small
          >{{ kinds[response.kind] }} · {{ response.author
          }}{{ response.ai !== 'human' ? ' · ' + authorship[response.ai] : '' }}</small
        >
        <strong>{{ response.title }}</strong>
      </span>
      <InkIcon name="caret-right" />
    </router-link>
    <router-link class="circle" v-for="name in book.fandoms" :key="name" :to="circleLink(name)">
      {{ name }}<InkIcon name="caret-right" />
    </router-link>
  </article>
</template>
<style scoped>
.moment svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}
.frontispiece {
  position: relative;
  isolation: isolate;
  padding: 18px 0;
}
.bound:has(img) {
  display: grid;
  grid-template-columns: 31% 1fr;
  align-items: center;
  gap: 0 18px;
}
.bound .art img {
  height: auto;
  box-shadow: 0 4px 12px #1112;
}
.bound .reading-actions { grid-column: 1 / -1; }
.bound + .at-source .quote { white-space: pre-line; line-height: 1.9; }
.art:empty {
  display: none;
}
.art img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}
.portrait .art {
  overflow: hidden;
  position: absolute;
  z-index: -1;
  inset: 0 calc(-1 * var(--gutter)) 0 30%;
  mask-image:
    linear-gradient(90deg, transparent 0%, #0001 14%, #0006 38%, #000 75%),
    linear-gradient(180deg, #000 58%, #000b 79%, transparent 100%);
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
  pointer-events: none;
}
.portrait:has(img) {
  padding-block: 23px 18px;
}
.portrait:has(img) .title {
  max-width: 58%;
}
.portrait:has(img) .title,
.portrait:has(img) .reading-actions button {
  text-shadow:
    0 1px 4px var(--surface-workbench),
    0 0 12px var(--surface-workbench);
}
.opening .art {
  aspect-ratio: 1.83;
  overflow: hidden;
  border-radius: 7px;
  margin-bottom: 18px;
}
.frontispiece h2 {
  margin: 0;
  font: 730 clamp(25px, 7.6vw, 36px)/1.35 var(--book-type);
  letter-spacing: 0.04em;
  text-wrap: balance;
}
.frontispiece small {
  display: block;
  text-wrap: pretty;
  margin-top: 6px;
  font-size: 13px;
}
.frontispiece small.place {
  margin: 0 0 4px;
  color: var(--text-secondary);
  letter-spacing: 0.055em;
}
.portrait:has(img[data-print='table.webp']) h2 {
  max-width: 4.5em;
  text-wrap: wrap;
}
.frontispiece small span {
  display: inline-block;
}
.frontispiece small span::before {
  content: '·';
  margin-inline: 7px;
}
@media (max-width: 355px) {
  .portrait small span::before {
    display: none;
  }
  .portrait small span {
    margin-left: 6px;
  }
}
.frontispiece small a {
  margin-block: -11px;
  padding-block: 11px;
}
.reading-actions,
.reading-actions a,
.circle {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  min-height: 44px;
  padding: 0;
}
.reading-actions {
  gap: 16px;
  margin-top: 18px;
}
.reading-actions button {
  padding-inline: 4px;
}
.reading-actions a {
  min-width: 110px;
  padding-inline: 16px;
  justify-content: center;
  border-radius: 9px;
  font-weight: 600;
  background: var(--text-primary);
  color: var(--surface-workbench);
}
.quote {
  display: block;
  font: 17px/1.82 var(--prose);
  white-space: pre-line;
  line-break: strict;
}
.quote small {
  display: flex;
  align-items: center;
  gap: 6px;
  font: 13px/1.55 var(--font-interface);
  margin-top: 9px;
}
.circle {
  color: var(--text-secondary);
}
.at-source,
.response {
  border-top: 1px solid var(--hairline-soft);
  padding: 16px 0 8px;
}
.response {
  display: flex;
  align-items: center;
  gap: 12px;
}
.response img {
  width: 30%;
  height: 84px;
  object-fit: cover;
  border-radius: 4px;
}
.response strong {
  display: block;
  font: 690 18px/1.55 var(--book-type);
  margin-top: 4px;
}
.response small {
  font-size: 12px;
  color: var(--text-secondary);
}
</style>
