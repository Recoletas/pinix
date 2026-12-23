<script setup>
import { computed, onMounted } from 'vue'
import { issueVisit } from './readingStudy'
import { ArrowRight, Bookmark, BookmarkCheck, Ellipsis, ChevronRight } from 'lucide-vue-next'
import { authorship, kinds } from '../../community/content.mjs'
import { menu, react, reacted, temporary } from './state'
import { startReading, selection } from './readingChannels'
import Cover from './Cover.vue'

const props = defineProps({ items: Array, current: Object })
const front = computed(() =>
  props.items.map((work, i) => {
    const pick = selection(work)
    const { link, action } = startReading(work)
    return {
      work,
      action,
      link: { ...link, state: { issueLead: i === 0 } },
      image: work.thumbnail || work.cover || pick?.image,
      category:
        pick?.category || (work.kind === 'world' ? (work.complete ? '完结' : '连载') : kinds[work.kind]),
      quote: pick?.quote || work.excerpt,
    }
  }),
)
onMounted(issueVisit)
</script>
<template>
  <section class="front" aria-label="推荐阅读">
    <router-link v-if="current" :to="startReading(current).link" class="continue">
      <span>接着读</span><strong>{{ current.title }}</strong
      ><ChevronRight />
    </router-link>
    <article
      v-for="({ work, image, category, quote, link, action }, i) in front"
      :key="work.id"
      :class="{ lead: i === 0 }"
    >
      <router-link :to="link" class="feature-main" :aria-label="'读《' + work.title + '》'">
        <Cover :source="image" :loading="i === 0 ? 'eager' : 'lazy'" />
        <div class="byline">
          {{ work.fandoms.join(' × ') || (work.id === work.world ? '原创' : work.worldTitle) }} <span>·</span>
          {{ category }}
        </div>
        <h2>{{ work.title }}</h2>
        <p>{{ quote }}</p>
      </router-link>
      <div class="credits">
        <router-link :to="link">{{ action }} <ArrowRight :size="16" /></router-link>
        <router-link class="credit" :to="'/profile/' + work.authorId"
          >{{ work.author
          }}<template v-if="work.ai !== 'human'"> · {{ authorship[work.ai] }}</template></router-link
        >
        <button
          v-if="!temporary"
          :aria-label="'收藏《' + work.title + '》'"
          :aria-pressed="reacted('save', work.id)"
          @click="react('save', work.id)"
        >
          <BookmarkCheck v-if="reacted('save', work.id)" /><Bookmark v-else />
        </button>
        <button v-if="!temporary" :aria-label="'更多关于《' + work.title + '》'" @click="menu(work)">
          <Ellipsis />
        </button>
      </div>
      <small class="why" v-if="work.score && !temporary">{{ work.reason }}</small>
    </article>
  </section>
</template>
<style scoped>
.front {
  padding: 0 var(--gutter);
}
.front article {
  padding: 23px 0 13px;
  border-bottom: 1px solid var(--hairline-soft);
}
.front article.lead {
  padding-top: 10px;
}
.feature-main {
  display: flow-root;
}
.front img {
  float: right;
  width: 28%;
  aspect-ratio: 3/4;
  border-radius: 8px;
  margin-left: 14px;
}
.lead img {
  float: none;
  width: 100%;
  aspect-ratio: 1.82;
  max-height: 280px;
  border-radius: 10px;
  margin: 0 0 16px;
  object-position: center 54%;
}
.byline {
  font-size: 13px;
  color: var(--accent);
}
.byline span {
  margin: 0 5px;
  color: var(--text-muted);
}
.front h2 {
  font: 650 clamp(20px, 5.6vw, 23px)/1.45 var(--font-body);
  margin: 5px 0 10px;
  text-wrap: balance;
}
.front .lead h2 {
  font-size: clamp(22px, 6.5vw, 28px);
}
.front p {
  white-space: pre-line;
  font: 400 clamp(15.5px, 4.15vw, 18px)/1.85 var(--font-body);
  text-spacing-trim: trim-start;
  line-break: strict;
  text-wrap: pretty;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 5;
  overflow: hidden;
}
.lead p {
  font-size: clamp(17px, 4.55vw, 20px);
}
.credits {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 7px;
}
.credits a {
  display: flex;
  gap: 6px;
  align-items: center;
  min-height: 44px;
  font-size: 14px;
  color: var(--accent);
  white-space: nowrap;
}
.credits .credit {
  color: var(--text-secondary);
  flex: 1;
  min-width: 0;
  margin-left: 6px;
  font-size: 12px;
  white-space: normal;
  line-height: 1.4;
}
.front .why {
  font-size: 12px;
}
.continue {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin-bottom: 8px;
  gap: 12px;
  font-size: 14px;
}
.continue span,
.continue svg {
  color: var(--text-secondary);
}
.continue strong {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.credits button {
  margin-right: -10px;
  color: var(--text-secondary);
}
.credits button[aria-pressed='true'] {
  color: var(--accent);
}
@media (max-width: 355px) {
  .front img:not(.lead img) {
    width: 25%;
    margin-left: 9px;
  }
}
</style>
