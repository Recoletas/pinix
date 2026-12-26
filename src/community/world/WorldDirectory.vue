<script setup>
import { computed, reactive, ref } from 'vue'
import { castGraph } from '../../services/community/worldGraph'
import { worldDirectory } from '../../services/community/worldDirectory'
import { options } from '../shell/runtime/theme'
import { imageUrl } from '../shell/runtime/scope'
import InkIcon from '../shell/ui/InkIcon.vue'
import Cover from '../shell/ui/Cover.vue'
import WorldLandscape from './WorldLandscape.vue'
import WorldCast from './WorldCast.vue'
import RelationGraph from './public/LazyRelationGraph'
const props = defineProps({ archive: Object, book: Object, graph: Object, memory: Object })
const castView = reactive(props.memory.cast)
defineEmits(['pick', 'map', 'chart', 'gallery', 'comic', 'origin'])
const content = computed(() => worldDirectory(props.book, props.archive))
const plates = computed(() => (options.pure ? [] : props.archive.pictures))
const localities = computed(() => {
  const used = new Set()
  return content.value.places.map((entry) => {
    const pin = !options.pure && props.archive.map && Number.isFinite(entry.x)
    const picture = content.value.art.get(entry.id)
    const image = !pin || picture?.links.length === 1 ? picture?.thumbnail : ''
    const plate = image && !used.has(image) ? image : ''
    if (plate) used.add(plate)
    return { entry, plate, pin }
  })
})
const exhibits = computed(() =>
  content.value.items.map((entry) => ({
    entry,
    source: content.value.source(entry),
  })),
)
const people = computed(() => castGraph(props.graph))
const order = computed(() =>
  people.value && !localities.value.some((row) => row.pin) ? ['cast', 'places'] : ['places', 'cast'],
)
const landscape = ref()
defineExpose({ back: () => landscape.value?.[0]?.back() })
</script>

<template>
  <div class="directory">
    <template v-for="section in order" :key="section">
      <template v-if="section === 'places'">
        <WorldLandscape
          ref="landscape"
          :book="book"
          :archive="archive"
          :memory="memory"
          :places="content.places"
          @map="$emit('map', $event)"
        />
        <section v-if="localities.length" class="localities">
          <button
            v-for="{ entry, plate, pin } in localities"
            :key="entry.id"
            @click="pin ? $emit('map', entry.id) : $emit('pick', entry.id)"
          >
            <Cover v-if="plate" :source="plate" loading="lazy" />
            <span v-else-if="pin" class="detail" :style="{ '--x': entry.x + '%', '--y': entry.y + '%' }">
              <Cover :source="archive.map" loading="lazy" />
            </span>
            <span class="spacer">
              <strong>{{ entry.name }}</strong>
              <span class="description">{{ entry.text }}</span>
            </span>
            <InkIcon :name="pin ? 'map-pin' : 'caret-right'" />
          </button>
        </section>
      </template>
      <WorldCast
        v-else
        v-model:expanded="castView.expanded"
        :preview="!!people"
        :cast="content.cast"
        :graph="!!graph"
        @pick="$emit('pick', $event)"
        @chart="$emit('chart')"
      >
        <RelationGraph
          v-if="people"
          compact
          direct
          portraits
          :graph="people"
          :memory="castView"
          :chapters="book.chapters"
          @pick="$emit('pick', $event)"
          @origin="(id, p) => $emit('origin', id, p)"
        />
      </WorldCast>
    </template>
    <button class="source" v-if="graph && !content.cast.length" @click="$emit('chart')">
      <InkIcon name="graph" />关系图
    </button>
    <section v-if="content.timeline.length" class="chronicle">
      <h3>
        纪事<small>{{ content.timeline.length }}</small>
      </h3>
      <article v-for="{ entry, source, cast, art, panel } in content.timeline" :key="entry.id">
        <button v-if="source" class="source" @click="$emit('origin', source.chapter.id, source.paragraph)">
          {{ source.chapter.title || '原文'
          }}{{ source.paragraph != null ? ' · 第 ' + (source.paragraph + 1) + ' 段' : '' }}
          <InkIcon name="arrow-up-right" />
        </button>
        <button class="entry" @click="$emit('pick', entry.id)">
          <strong>{{ entry.name }}<InkIcon name="caret-right" /></strong>
          <span class="description">{{ entry.text }}</span>
        </button>
        <button v-if="!options.pure && panel" class="panel" @click="$emit('comic', entry.id)">
          <span
            class="crop"
            :style="{ backgroundImage: 'url(' + imageUrl(panel.url) + ')', backgroundPosition: panel.crop }"
          />
          <span><InkIcon name="rows" />{{ archive.comic.title }}</span>
        </button>
        <button v-else-if="!options.pure && art" class="page" @click="$emit('gallery', entry.id)">
          <Cover :source="art.thumbnail" loading="lazy" />
          <span>{{ art.caption || '插图' }}</span>
        </button>
        <div v-if="cast.length" class="cast">
          <button v-for="actor in cast" :key="actor.id" @click="$emit('pick', actor.id)">
            {{ actor.name }}
          </button>
        </div>
      </article>
    </section>
    <section v-if="exhibits.length" class="exhibits">
      <h3>
        博物<small>{{ exhibits.length }}</small>
      </h3>
      <article v-for="{ entry, source } in exhibits" :key="entry.id">
        <button class="entry" @click="$emit('pick', entry.id)">
          <strong>{{ entry.name }}<InkIcon name="caret-right" /></strong>
          <span class="description">{{ entry.text }}</span>
        </button>
        <button v-if="source" class="citation" @click="$emit('origin', source.chapter.id, source.paragraph)">
          <span v-if="source.quote">{{ source.quote }}</span>
          <small>{{ source.chapter.title || '回到原文' }}<InkIcon name="arrow-up-right" /></small>
        </button>
      </article>
    </section>
    <button v-if="plates.length" class="album" @click="$emit('gallery')">
      <strong>图册<InkIcon name="caret-right" /></strong>
      <span>
        <Cover
          v-for="pic in plates.slice(0, 3)"
          :key="pic.placement"
          :source="pic.thumbnail"
          loading="lazy"
        />
      </span>
    </button>
  </div>
</template>

<style scoped>
.directory {
  padding-bottom: 14px;
}
h3 small {
  display: inline;
  margin-inline-start: 9px;
  font: 400 13px/1.4 var(--font-interface);
  color: var(--text-secondary);
}
h3,
.album strong {
  font: 720 20px/1.45 var(--book-type);
  margin: 0;
}
button {
  padding: 0;
  white-space: normal;
  text-align: left;
  overflow-wrap: anywhere;
}
svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--text-secondary);
}
strong {
  font-size: 16px;
  font-weight: 620;
  display: flex;
  align-items: center;
  gap: 7px;
}
.description {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-secondary);
  margin-top: 4px;
}
.localities button {
  display: flex;
  gap: 14px;
  align-items: center;
  border-bottom: 1px solid var(--hairline-soft);
  width: 100%;
  padding-block: 14px;
}
.detail,
.localities img,
.page img {
  flex-shrink: 0;
  width: 76px;
  height: 66px;
  object-fit: cover;
  border-radius: 4px;
}
.detail {
  overflow: hidden;
  position: relative;
}
.detail img {
  position: absolute;
  inset: 0;
  width: 400%;
  height: 400%;
  max-width: none;
  border-radius: 0;
  object-position: var(--x) var(--y);
  transform: translate(clamp(-75%, 12.5% - var(--x), 0%), clamp(-75%, 12.5% - var(--y), 0%));
}
.localities svg {
  width: 19px;
  height: 19px;
}
.ensemble:has(.connections) {
  border-bottom: 1px solid var(--hairline-soft);
}
.chronicle,
.exhibits,
.album {
  margin-top: 23px;
}
.chronicle article {
  margin-left: 5px;
  padding: 0 0 8px 20px;
  position: relative;
}
.chronicle article::after,
.chronicle article::before {
  content: '';
  position: absolute;
  top: 20px;
  background: var(--text-secondary);
  left: -1px;
  width: 1px;
  bottom: -20px;
  opacity: 0.36;
}
.chronicle article:last-child::after {
  display: none;
}
.chronicle article::before {
  z-index: 1;
  opacity: 1;
  top: 18px;
  left: -4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  box-shadow: 0 0 0 4px var(--surface-workbench);
}
.entry {
  display: block;
  width: 100%;
}
.entry:first-child {
  padding-top: 10px;
}
.source,
.page,
.cast button,
.citation small {
  font-size: 13px;
  color: var(--text-secondary);
  display: flex;
  gap: 6px;
  min-height: 44px;
  align-items: center;
}
.panel,
.page {
  margin-top: 10px;
}
.panel {
  display: block;
  width: 100%;
  position: relative;
}
.crop {
  display: block;
  aspect-ratio: 3;
  background-size: cover;
  border-radius: 3px;
}
.panel span:last-of-type {
  position: absolute;
  bottom: 8px;
  left: 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 7px;
  background: #161515da;
  color: white;
  font-size: 12px;
  border-radius: 3px;
}
.panel svg {
  color: white;
}
.cast {
  display: flex;
  gap: 0 16px;
  flex-wrap: wrap;
}
.exhibits article {
  margin: 12px 0;
  padding: 6px 16px 14px;
  background: var(--surface-workbench-muted);
  border-top: 1px solid color-mix(in srgb, var(--text-primary) 35%, transparent);
}
.citation {
  display: block;
  margin-top: 12px;
  width: 100%;
}
.citation span {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font: 16px/1.72 var(--prose);
}
.citation small {
  margin-bottom: -10px;
}
.album {
  width: 100%;
  display: block;
}
.album strong {
  justify-content: space-between;
  margin-bottom: 12px;
}
.album span {
  display: flex;
  gap: 6px;
  overflow: hidden;
  border-radius: 6px;
}
.album img {
  flex: 1;
  min-width: 0;
  height: 145px;
  object-fit: cover;
}
</style>
