<script setup>
import { computed } from 'vue'
import { worldGraph } from '../../../services/community/worldGraph'
import { data } from '../../shell/runtime/scope'
import { options } from '../../shell/runtime/theme'
import { selection } from '../../reading/public/readingChannels'
import { circleLink } from '../../../../community/fandoms.mjs'
import Cover from '../../shell/ui/Cover.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'
import AtlasInset from '../AtlasInset.vue'

const props = defineProps({ book: Object, lead: Boolean, branched: Boolean })
const link = computed(() => '/world/' + encodeURIComponent(props.book.id))
const archive = computed(() => data.value.worlds[props.book.id])
const objects = computed(() => archive.value?.objects || [])
const map = computed(() => !options.pure && !!archive.value?.map)
const chart = computed(() => !options.pure && archive.value && worldGraph(archive.value))
const browse = computed(() => props.lead && map.value)
const image = computed(() => props.book.cover || selection(props.book)?.image || props.book.thumbnail)
const places = computed(() => {
  const list = objects.value
  return ['place', 'person', 'event'].map((kind) => list.find((o) => o.kind === kind)).filter(Boolean)
})
const clue = computed(() => {
  if (props.book.setting) return props.book.setting
  const focus = places.value.at(-1)?.kind === 'event' ? places.value.at(-1) : places.value[0]
  if (focus?.text && (places.value.length > 1 || focus.kind === 'event')) return focus.text
  return props.book.excerpt?.trim().split(/(?<=[。！？”])/u)[0]
})
const icons = { place: 'map-pin', person: 'user', event: 'clock' }
</script>

<template>
  <article class="world-entry">
    <AtlasInset
      v-if="browse"
      :archive="archive"
      :drawing="book.version"
      @expand="$router.push(link + '?tab=档案#places')"
      @select="$router.push({ path: link, query: { tab: '档案', place: $event }, hash: '#places' })"
    />
    <router-link :to="link" class="world-title" :class="{ vista: lead && image && !options.pure && !browse }">
      <Cover v-if="!browse" :source="image" :loading="lead ? 'eager' : 'lazy'" />
      <div>
        <h2>{{ book.title }}<InkIcon v-if="browse" name="arrow-up-right" /></h2>
        <p>{{ clue }}</p>
      </div>
    </router-link>
    <div v-if="chart || map || places.length || book.fandoms.length || branched" class="places">
      <router-link v-if="map" :to="link + '?tab=档案#places'" :aria-label="book.title + '地图'">
        <InkIcon name="map-trifold" />地图
      </router-link>
      <router-link v-if="chart" :to="link + '?tab=档案#people'" :aria-label="book.title + '关系图'">
        <InkIcon name="graph" />关系图
      </router-link>
      <router-link v-for="o of places.filter(item => item.kind === 'place' ? !map : !chart)"  :key="o.id" :to="link + '/' + encodeURIComponent(o.id)">
        <InkIcon :name="icons[o.kind]" />{{ o.name }}
      </router-link>
      <router-link v-if="branched" :to="link + '?tab=二创'">衍生作品</router-link>
      <router-link class="ip" v-for="name in book.fandoms" :key="name" :to="circleLink(name)">
        {{ name }}<InkIcon name="caret-right" />
      </router-link>
    </div>
  </article>
</template>

<style scoped>
.world-entry {
  margin: 0 var(--gutter);
  padding: 18px 0 16px;
  border-bottom: 1px solid var(--hairline-soft);
}
.world-entry:first-of-type {
  padding-top: 10px;
}
.atlas-inset + .world-title { margin-top: 12px; }
.atlas-inset + .world-title h2 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 22px;
}
.atlas-inset + .world-title h2 svg { color: var(--text-secondary); }
.world-title {
  display: flex;
  gap: 15px;
  align-items: center;
  min-height: 56px;
}
.world-title img[data-print='classic-plum.webp'] { object-position: 35% 30%; clip-path: inset(6% 0); }
.world-title img {
  order: 1;
  width: 29%;
  object-fit: cover;
  aspect-ratio: 1.2;
  border-radius: 6px;
}
.world-title div {
  flex: 1;
  min-width: 0;
}
.world-title h2 {
  font: 720 19px/1.4 var(--book-type);
  overflow-wrap: anywhere;
}
.world-title p {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 6px;
  line-height: 1.65;
  font-size: 14px;
  color: var(--text-secondary);
}
.vista:has(img) {
  position: relative;
  isolation: isolate;
  min-height: clamp(174px, 51vw, 290px);
  align-items: end;
  padding: 28px 18px 17px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--ink-photo);
  color: var(--paper-photo);
}
.vista img,
.vista:has(img)::before {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
}
.vista:has(img)::before {
  content: '';
  z-index: -1;
  background: linear-gradient(180deg, transparent, var(--shade-photo) 90%);
}
.vista:has(img) h2 {
  font-size: 25px;
}
.vista:has(img) p {
  color: inherit;
  text-wrap: pretty;
}
.places {
  display: flex;
  gap: 0 18px;
  flex-wrap: wrap;
  margin: 3px 0 -8px;
}
.places a {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  font-size: 14px;
  color: var(--text-secondary);
}
.ip {
  margin-inline-start: auto;
}
.ip + .ip {
  margin-inline-start: 0;
}
.places svg {
  width: 18px;
  height: 18px;
}
</style>
