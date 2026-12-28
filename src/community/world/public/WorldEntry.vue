<script setup>
import { computed, toRef } from 'vue'
import { castGraph, worldGraph } from '../../../services/community/worldGraph'
import { useArchiveRange } from './useArchiveRange'
import { options } from '../../shell/runtime/theme'
import { selection } from '../../reading/public/readingChannels'
import { circleLink } from '../../../../community/fandoms.mjs'
import Cover from '../../shell/ui/Cover.vue'
import InkIcon from '../../shell/ui/InkIcon.vue'

const props = defineProps({ book: Object, lead: Boolean, branched: Boolean, directory: Boolean })
const link = computed(() => '/world/' + encodeURIComponent(props.book.id))
const { archive, current } = useArchiveRange(toRef(props, 'book'))
const objects = computed(() => archive.value?.objects || [])
const map = computed(() => !options.pure && !!archive.value?.map)
const chart = computed(() => !options.pure && archive.value && worldGraph(archive.value))
const card = computed(() => (current.value ? archive.value?.book : props.book))
const image = computed(
  () => card.value && (card.value.cover || selection(card.value)?.image || card.value.thumbnail),
)
const places = computed(() => {
  const list = objects.value
  return ['place', 'person', 'event'].map((kind) => list.find((o) => o.kind === kind)).filter(Boolean)
})
const clue = computed(() => {
  if (props.book.source?.worldArchive) return props.book.excerpt
  if (card.value?.setting) return card.value.setting
  const focus = places.value.at(-1)?.kind === 'event' ? places.value.at(-1) : places.value[0]
  if (focus?.text && (places.value.length > 1 || focus.kind === 'event')) return focus.text
  return card.value?.excerpt?.trim().split(/(?<=[。！？”])/u)[0]
})
const icons = { place: 'map-pin', person: 'user', event: 'clock' }
const shortcut = computed(() => {
  const pin = map.value && objects.value.find((o) => o.kind === 'place' && Number.isFinite(o.x))
  if (pin)
    return {
      icon: 'map-pin',
      title: pin.name,
      label: props.book.title + '地图 · ' + pin.name,
      to: { path: link.value, query: { tab: '档案', place: pin.id }, hash: '#places' },
    }
  if (castGraph(chart.value))
    return {
      icon: 'graph',
      title: '人物关系',
      to: { path: link.value, query: { tab: '档案' }, state: { worldLanding: 'cast' } },
    }
  const pick = places.value.find((o) => o.kind === 'person') || places.value[0]
  if (pick)
    return { icon: icons[pick.kind], title: pick.name, to: link.value + '/' + encodeURIComponent(pick.id) }
  return null
})
</script>

<template>
  <article class="world-entry">
    <div class="edition" :class="{ lead: lead && !book.source?.worldArchive, bound: book.source?.worldArchive, flat: options.pure }">
      <Cover :source="image" :loading="lead ? 'eager' : 'lazy'" />
      <div class="caption">
        <router-link :to="{ path: link, state: { worldLanding: 'home' } }" class="world-title">
          <h2>{{ book.title }}</h2>
          <p v-if="clue">{{ clue }}</p>
        </router-link>
        <router-link
          v-if="directory && shortcut"
          :to="shortcut.to"
          class="shortcut"
          :aria-label="shortcut.label"
        >
          <InkIcon :name="shortcut.icon" /><span>{{ shortcut.title }}</span
          ><InkIcon name="caret-right" />
        </router-link>
      </div>
    </div>
    <div
      v-if="!directory && (chart || map || places.length || book.fandoms.length || branched)"
      class="places"
    >
      <router-link v-if="map" :to="link + '?tab=档案#places'" :aria-label="book.title + '地图'">
        <InkIcon name="map-trifold" />地图
      </router-link>
      <router-link v-if="chart" :to="link + '?tab=档案#people'" :aria-label="book.title + '关系图'">
        <InkIcon name="graph" />关系图
      </router-link>
      <router-link
        v-for="o of places.filter((item) => (item.kind === 'place' ? !map : !chart))"
        :key="o.id"
        :to="link + '/' + encodeURIComponent(o.id)"
      >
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
  padding: 18px 0;
  border-bottom: 1px solid var(--hairline-soft);
}
.world-entry:first-of-type {
  padding-top: 6px;
}
.edition {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
}
.edition img {
  order: 1;
  flex: none;
  width: 29%;
  object-fit: cover;
  aspect-ratio: 1.07;
  border-radius: 6px;
}
.edition.bound img {
  width: 26%;
  aspect-ratio: auto;
  border-radius: 2px;
  box-shadow: 0 3px 9px #10162124;
}
.edition img[data-print='classic-plum.webp'] {
  object-position: 35% 30%;
  clip-path: inset(6% 0);
}
.caption,
.world-title {
  flex: 1;
  min-width: 0;
}
.caption {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.world-title {
  display: block;
  min-height: 48px;
  width: 100%;
}
.world-title::after {
  content: '';
  position: absolute;
  inset: 0;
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
  margin-top: 4px;
  line-height: 1.6;
  font-size: 14px;
  color: var(--text-secondary);
}
.edition.lead {
  display: block;
}
.lead img {
  width: 100%;
  aspect-ratio: 1.85;
  border-radius: 9px;
}
.lead img + .caption {
  margin-top: 14px;
}
.lead h2 {
  font-size: 23px;
}
.lead h2,
.lead p {
  text-wrap: balance;
}
@media (max-width: 350px) {
  .lead p {
    font-size: 13px;
  }
}
.shortcut {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 48px;
  gap: 6px;
  font-size: 14px;
  max-width: 100%;
  margin-bottom: -10px;
}
.shortcut span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.shortcut svg {
  width: 17px;
  height: 17px;
  color: var(--text-secondary);
}
.shortcut svg:last-child {
  width: 12px;
}
:is(.lead, .flat) .caption {
  flex-flow: row wrap;
  align-items: center;
  gap: 0 12px;
}
:is(.lead, .flat) .world-title {
  flex-basis: max-content;
  width: auto;
  max-width: 100%;
}
:is(.lead, .flat) .world-title p {
  contain: inline-size;
}
:is(.lead, .flat) .shortcut {
  max-width: 39%;
  margin: 0;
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
