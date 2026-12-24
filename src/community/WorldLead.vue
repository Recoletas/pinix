<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { circleLink } from '../../community/fandoms.mjs'
import { authorship } from '../../community/content.mjs'
import { readLink, options, imageUrl } from './state'
import { selection, startReading } from './readingChannels'
import { passageLink, sourceLabel } from './worldScene'
import Cover from './Cover.vue'
import InkIcon from './InkIcon.vue'
import ReaderGallery from './ReaderGallery.vue'

const props = defineProps({ book: Object, moment: Object, archive: Object })
defineEmits(['directory', 'pick'])
const gallery = ref()
const router = useRouter()
const plate = computed(() => {
  const picture = props.moment?.picture
  const item = picture && props.archive.pictures.find((p) => p.placement === picture.placement)
  return item && { ...item, src: imageUrl(item.url) }
})
const hero = computed(() => {
  if (options.pure) return
  const m = props.moment
  return (
    plate.value?.thumbnail ||
    m?.response?.thumbnail ||
    m?.response?.cover ||
    (!m?.chapter && (props.book.cover || selection(props.book)?.image))
  )
})
const source = computed(() => {
  const m = props.moment
  return m?.chapter ? passageLink(props.book, m.chapter.id, m.paragraph) : startReading(props.book).link
})
function open() {
  if (plate.value) gallery.value.zoom(0)
  else router.push(props.moment?.response ? readLink(props.moment.response) : source.value)
}
defineExpose({
  get opened() {
    return gallery.value?.preview
  },
})
</script>
<template>
  <article class="moment">
    <button
      v-if="hero"
      class="hero"
      :aria-label="plate ? '查看段后插图' : '阅读' + (moment?.response?.title || book.title)"
      @click="open"
    >
      <Cover :source="hero" />
    </button>
    <ReaderGallery
      v-if="plate"
      ref="gallery"
      archive
      :row="book"
      :pictures="[plate]"
      @return="router.push(source)"
    />
    <h2 v-if="moment?.entry">{{ moment.entry.name }}</h2>
    <router-link class="quote" :to="source">{{ moment?.text || book.excerpt }}</router-link>
    <div class="row source">
      <router-link :to="source">
        {{ moment?.chapter ? sourceLabel(moment.chapter, moment.paragraph) : startReading(book).action }}
        <InkIcon name="arrow-right" />
      </router-link>
      <button @click="$emit('directory')"><InkIcon name="list-bullets" />目录</button>
    </div>
    <div class="near" v-if="moment?.links.length">
      <button v-for="o of moment.links" :key="o.id" @click="$emit('pick', o)">
        {{ o.name }}<InkIcon name="caret-right" />
      </button>
    </div>
    <router-link v-if="moment?.response" class="response" :to="readLink(moment.response)">
      <strong>{{ moment.response.title }}</strong> · {{ moment.response.author }}
      <small v-if="moment.response.ai !== 'human'">{{ authorship[moment.response.ai] }}</small>
    </router-link>
    <div v-if="!moment?.chapter" class="credit">
      <router-link :to="'/profile/' + book.authorId">{{ book.author }}</router-link>
      <router-link v-for="name in book.fandoms" :key="name" :to="circleLink(name)">{{ name }}</router-link>
    </div>
  </article>
</template>
<style scoped>
.moment {
  padding-top: 16px;
}
.moment .hero {
  width: 100%;
  padding: 0;
  display: block;
  min-height: 0;
}
.hero:empty {
  display: none;
}
.hero img {
  width: 100%;
  aspect-ratio: 16/9;
  border-radius: 5px;
  object-fit: cover;
  margin-bottom: 16px;
}
.moment h2 {
  font: 650 22px/1.5 var(--book-type);
  margin: 6px 0;
}
.quote {
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-line;
  font: clamp(21px, 5.6vw, 23px)/1.63 var(--prose);
  padding-top: 9px;
  text-wrap: pretty;
}
.hero:not(:empty) ~ .quote {
  font-size: 18px;
  line-height: 1.67;
  padding-top: 0;
}
.source {
  margin-top: 6px;
  font-size: 14px;
}
.source a,
.near button,
.credit a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 48px;
}
.source button {
  padding: 0;
  flex: none;
  color: var(--text-secondary);
  min-height: 48px;
}
.moment svg {
  width: 17px;
  height: 17px;
}
.near,
.credit {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  margin-top: 10px;
  border-top: 1px solid var(--hairline-soft);
}
.near button {
  padding: 0;
  gap: 4px;
  font-weight: 560;
}
.near svg {
  width: 14px;
  color: var(--text-secondary);
}
.credit {
  font-size: 14px;
  color: var(--text-secondary);
}
.response {
  display: block;
  padding: 14px 0;
}
</style>
