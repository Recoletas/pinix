<script setup>
import { computed, ref } from 'vue'
import { roles } from '../../../community/content.mjs'
import { options } from '../shell/runtime/theme'
import Cover from '../shell/ui/Cover.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
import { connections, passageLink } from './worldScene'

const props = defineProps({
  book: Object,
  archive: Object,
  entry: Object,
  sourceParagraph: Number,
  insideMap: Boolean,
})
defineEmits(['pick', 'map', 'gallery', 'origin', 'comic'])
const info = computed(() => connections(props.archive, props.entry))
const events = computed(() => info.value.links.filter((o) => o.kind === 'event'))
const people = (ids) => props.archive.objects.filter((o) => o.kind === 'person' && ids.includes(o.id))
const neighbors = computed(() =>
  info.value.links.filter((o) => o.kind !== 'event' && !(props.entry.kind === 'event' && o.kind === 'place')),
)
const locations = computed(() =>
  props.entry.kind === 'event'
    ? info.value.links
        .filter((o) => o.kind === 'place')
        .map((o) => ({
          ...o,
          pin: !options.pure && props.archive.map && Number.isFinite(o.x),
          image:
            !options.pure &&
            props.archive.pictures.find(
              (pic) => pic.links.includes(o.id) && !pic.links.includes(props.entry.id),
            ),
        }))
    : [],
)
const onlyKnown = ref(false)
const known = computed(() => info.value.facts.filter((f) => f.knownBy.includes(props.entry.id)))
const filterable = computed(
  () => props.entry.kind === 'person' && known.value.length && known.value.length < info.value.facts.length,
)
const knows = (fact) =>
  people(fact.knownBy)
    .map((o) => o.name)
    .join('、')
const chapter = (id) => props.book.chapters?.find((ch) => ch.id === id)?.title
const passages = computed(() =>
  (props.entry.passages || []).filter(
    (p) =>
      props.sourceParagraph == null ||
      p.chapter !== props.archive.chapter ||
      p.paragraph <= props.sourceParagraph,
  ),
)
</script>
<template>
  <article class="record folder">
    <div v-if="!insideMap" class="row">
      <h2>{{ entry.name }}</h2>
      <small>{{ roles[entry.kind] }}</small>
    </div>
    <p class="description">{{ entry.text }}</p>
    <button v-if="entry.at && !passages.length" class="source" @click="$emit('origin', entry.at)">
      出自〈{{ chapter(entry.at) || '原作' }}〉<InkIcon name="arrow-right" />
    </button>
    <section v-for="event in events" :key="event.id" class="event">
      <button class="heading" @click="$emit('pick', event.id)">{{ event.name }}<InkIcon name="caret-right" /></button>
      <p>{{ event.text }}</p>
      <div class="links">
        <button
          v-for="actor of people(event.related).filter((p) => p.id !== entry.id)"
          :key="actor.id"
          @click="$emit('pick', actor.id)"
        >
          {{ actor.name }}<InkIcon name="caret-right" />
        </button>
        <button v-if="event.at" class="source" @click="$emit('origin', event.at)">
          出自〈{{ chapter(event.at) || '原作' }}〉
        </button>
      </div>
    </section>
    <div v-if="!options.pure" class="links">
      <button v-if="!insideMap && archive.map && Number.isFinite(entry.x)" @click="$emit('map', entry.id)">
        <InkIcon name="map-pin" />在地图看
      </button>
      <button v-if="info.pictures.length" @click="$emit('gallery', entry.id)"><InkIcon name="image" />相关插图</button>
      <button v-if="archive.comic?.panels.some(p=>p.links.includes(entry.id))" @click="$emit('comic',entry.id)"><InkIcon name="rows"/>漫画</button>
    </div>
    <div v-if="info.facts.length" class="ruled">
      <header class="row">
        <h3>{{ entry.kind === 'person' ? '经历与知情' : '相关事实' }}</h3>
        <button v-if="filterable" class="source" :aria-pressed="onlyKnown" @click="onlyKnown = !onlyKnown">
          {{ onlyKnown ? '查看全部' : '只看本人知情' }}
        </button>
      </header>
      <div v-for="fact of filterable && onlyKnown ? known : info.facts" :key="fact.id" class="fact">
        <p>{{ archive.objects.find((o) => o.id === fact.subject)?.name }} · {{ fact.text }}</p>
        <small v-if="knows(fact)">知情人 {{ knows(fact) }}</small>
        <button v-if="fact.at" class="source" @click="$emit('origin', fact.at, fact.paragraph)">
          出自〈{{ chapter(fact.at) || '原作' }}〉<span v-if="fact.paragraph != null">第 {{ fact.paragraph + 1 }} 段</span><InkIcon name="arrow-right" />
        </button>
      </div>
    </div>
    <div v-for="place of locations" :key="place.id" class="location row ruled">
      <button @click="$emit(place.pin ? 'map' : 'pick', place.id)">
        <InkIcon name="map-pin" v-if="place.pin" />{{ place.name }}<InkIcon name="caret-right" />
      </button>
      <button v-if="place.image" class="see-art" @click="$emit('gallery', place.id)">
        <Cover :source="place.image.thumbnail" />地点插图
      </button>
    </div>
    <div v-if="neighbors.length" class="links ruled">
      <button v-for="other in neighbors" :key="other.id" @click="$emit('pick', other.id)">
        {{ other.name }}<InkIcon name="caret-right" />
      </button>
    </div>
    <section v-if="passages.length" class="ruled">
      <h3>前文提及</h3>
      <a
        v-for="p in passages"
        :key="p.chapter + ':' + p.paragraph"
        class="passage"
        :href="$router.resolve(passageLink(book, p.chapter, p.paragraph)).href"
        @click.prevent="$emit('origin', p.chapter, p.paragraph)"
      >
        {{ p.quote }}
        <small>{{ chapter(p.chapter) }} · 第 {{ p.paragraph + 1 }} 段 <InkIcon name="arrow-right" /></small>
      </a>
    </section>
    <p v-if="entry.visual" class="muted">{{ entry.visual }}</p>
    <slot />
  </article>
</template>
<style scoped>
.record {
  padding-block: 12px 18px;
  font-size: 15px;
  line-height: 1.8;
}
.record h2,
.record .heading {
  font: 700 21px/1.4 var(--book-type);
}
.record .heading {
  font-size: 18px;
}
.record .row {
  margin-bottom: 8px;
}
.record .location {
  gap: 12px;
}
.record .see-art {
  color: var(--text-secondary);
  font-size: 13px;
  white-space: nowrap;
}
.see-art img {
  width: 62px;
  height: 42px;
  border-radius: 4px;
  object-fit: cover;
}
.record .description {
  font: 16px/1.85 var(--font-body);
}
.record button {
  padding-inline: 0;
  gap: 5px;
  text-align: left;
}
.record svg {
  width: 16px;
  height: 16px;
}
.record .source {
  color: var(--text-secondary);
  font-size: 13px;
}
.record .links {
  display: flex;
  gap: 0 22px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 14px;
}
.record .links .source {
  margin-left: auto;
}
.ruled,
.event {
  border-top: 1px solid var(--hairline-soft);
  padding-top: 13px;
  margin-top: 12px;
}
.event {
  padding-top: 4px;
}
.passage {
  display: block;
  padding: 4px 0 14px;
  font: 16px/1.85 var(--font-body);
}
.passage small {
  font: 13px/1.8 var(--font-interface);
  margin-top: 5px;
}
.fact + .fact {
  margin-top: 8px;
}
</style>
