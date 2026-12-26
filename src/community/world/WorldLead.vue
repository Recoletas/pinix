<script setup>
import { computed, ref } from 'vue'
import { circleLink } from '../../../community/fandoms.mjs'
import { authorship, kinds } from '../../../community/content.mjs'
import { readLink, imageUrl } from '../shell/runtime/scope'
import { options } from '../shell/runtime/theme'
import { selection, startReading } from '../reading/public/readingChannels'
import { worldDirectory } from '../../services/community/worldDirectory'
import { passageLink, sourceLabel } from './worldScene'
import WorldCast from './WorldCast.vue'
import WorldLandscape from './WorldLandscape.vue'
import Cover from '../shell/ui/Cover.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import ReaderGallery from '../reading/public/ReaderGallery.vue'

const props = defineProps({ book: Object, moment: Object, archive: Object, graph: Object, memory: Object })
defineEmits(['directory', 'pick', 'map', 'chart', 'gallery'])
const gallery = ref(),
  landscape = ref()
const guide = computed(() => worldDirectory(props.book, props.archive))
const reading = computed(() => startReading(props.book))
const front = computed(() => props.book.cover || selection(props.book)?.image)
const note = computed(() => props.book.setting || props.book.tags.slice(0, 2).join(' · '))
const plate = computed(() => {
  if (options.pure) return
  const picture = props.moment?.picture
  const item = picture && props.archive.pictures.find((p) => p.placement === picture.placement)
  return item && { ...item, src: imageUrl(item.url) }
})
const source = computed(() => {
  const m = props.moment
  return m?.chapter && passageLink(props.book, m.chapter.id, m.paragraph)
})
const response = computed(() => props.moment?.response)
const item = (id) => props.archive.objects.find((o) => o.id === id)
defineExpose({
  back: () => landscape.value?.back(),
  get opened() {
    return gallery.value?.preview
  },
})
</script>
<template>
  <article class="moment">
    <header class="frontispiece">
      <Cover :source="front" loading="eager" />
      <div>
        <small>
          <router-link :to="'/profile/' + book.authorId">{{ book.author }}</router-link>
          <span v-if="note">{{ note }}</span>
          <span v-if="book.ai !== 'human'">{{ authorship[book.ai] }}</span>
        </small>
        <h2>{{ book.title }}</h2>
        <p v-if="!front || options.pure || !note || (!archive.map && !guide.places.length && !source)">
          {{ book.excerpt }}
        </p>
      </div>
    </header>
    <div class="reading-actions source">
      <router-link :to="reading.link"><InkIcon name="book-open" />{{ reading.action }}</router-link>
      <button @click="$emit('directory')"><InkIcon name="list-bullets" />目录</button>
      <button v-if="!options.pure && archive.pictures.length" @click="$emit('gallery')">
        <InkIcon name="images" />图册
      </button>
    </div>
    <WorldLandscape
      class="panorama"
      ref="landscape"
      brief
      :book="book"
      :memory="memory"
      :places="guide.places"
      :archive="archive"
      @map="$emit('map', $event)"
      @pick="$emit('pick', item($event))"
    />
    <WorldCast
      brief
      :cast="guide.cast"
      :graph="!!graph"
      @pick="$emit('pick', item($event))"
      @chart="$emit('chart')"
    />
    <section v-if="source" class="at-source">
      <h3>{{ moment.entry?.name || moment.chapter.title }}</h3>
      <button v-if="plate" class="picture" aria-label="查看段后插图" @click="gallery.zoom(0)">
        <Cover :source="plate.thumbnail" />
      </button>
      <ReaderGallery
        v-if="plate"
        ref="gallery"
        archive
        :row="book"
        :pictures="[plate]"
        @return="$router.push(source)"
      />
      <router-link class="quote" :to="source">{{ moment.text }}</router-link>
      <div class="source">
        <router-link :to="source"
          >{{ sourceLabel(moment.chapter, moment.paragraph) }}<InkIcon name="arrow-up-right"
        /></router-link>
      </div>
    </section>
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
  overflow: hidden;
  padding: 18px 0;
  border-bottom: 1px solid var(--hairline-soft);
}
.frontispiece img,
.frontispiece:has(img)::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -1;
}
.frontispiece:has(img) {
  min-height: clamp(134px, 39vw, 205px);
  display: flex;
  align-items: end;
  padding: 50px var(--gutter) 16px;
  margin: 0 calc(-1 * var(--gutter));
  color: #fff;
  background: #222;
}
.frontispiece:has(img)::after {
  content: '';
  background:
    linear-gradient(0deg, #111112d6, transparent 96%), linear-gradient(84deg, #10101463, transparent 85%);
}
.frontispiece small {
  color: inherit;
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  align-items: center;
  font-size: 13px;
  letter-spacing: 0.015em;
}
.frontispiece small span::before {
  content: '·';
  margin-right: 9px;
}
.frontispiece small a {
  padding: 12px 0;
  margin: -12px 0;
}
.frontispiece h2 {
  margin: 7px 0 0;
  font: 735 clamp(24px, 7.35vw, 34px)/1.38 var(--book-type);
  letter-spacing: 0.04em;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.frontispiece p,
.quote {
  margin: 10px 0 0;
  font: 17px/1.68 var(--prose);
  line-break: strict;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.source,
.reading-actions button,
.source a,
.circle {
  display: flex;
  align-items: center;
  gap: 7px;
}
.reading-actions {
  padding: 10px 0;
  border-bottom: 1px solid var(--hairline-soft);
  gap: clamp(12px, 5vw, 24px);
  font-size: 14px;
}
.reading-actions button,
.source a,
.circle {
  padding: 0;
  min-height: 44px;
}
.reading-actions a {
  justify-content: center;
  flex: 1;
  max-width: 162px;
  white-space: nowrap;
  background: var(--text-primary);
  color: var(--surface-workbench);
  border-radius: 8px;
  font-weight: 600;
  padding: 0 10px;
}
.at-source,
.response {
  border-top: 1px solid var(--hairline-soft);
  padding: 16px 0 8px;
}
.at-source h3 {
  font: 720 20px/1.5 var(--book-type);
  margin: 0;
}
.picture {
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border-radius: 5px;
  margin: 12px 0;
}
.picture img {
  width: 100%;
  height: clamp(140px, 46vw, 240px);
  object-fit: cover;
  display: block;
}
.at-source .source,
.circle {
  font-size: 13px;
  color: var(--text-secondary);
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
