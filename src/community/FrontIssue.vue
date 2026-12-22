<script>
import { sampleArt } from '../../community/sampleArt.mjs'

const selections = [
  {
    id: 'hogsmeade-mending',
    image: sampleArt.window,
    category: '短篇',
    quote: '“多比付了三个纳特，”他说，\n“是请您把洞往旁边挪一挪。”',
  },
  {
    id: 'winter',
    image: sampleArt.cover,
    category: '节选两章',
    quote:
      '十二月的最后一天，\n有人送来一只不走的钟。\n母亲让我把它送回去。她说，\n城里还没有穷到要卖时间的地步。',
  },
  { id: 'beika-owl', category: '推理' },
  { id: 'owl-post', image: sampleArt.marble, category: '书信' },
]
export function inIssue(w) {
  return w.sample && w.version === w.id + '-1' && selections.some((s) => s.id === w.id)
}
</script>
<script setup>
import { computed, onMounted } from 'vue'
import { issueVisit } from './readingStudy'
import { ArrowRight, Bookmark, BookmarkCheck } from 'lucide-vue-next'
import { authorship } from '../../community/content.mjs'
import { card, fromProgress, latestPosition, options, react, reacted, readLink, temporary } from './state'
import Cover from './Cover.vue'
const front = computed(() =>
  selections
    .flatMap((selection) => {
      const work = card(selection.id)
      if (!work || !inIssue(work)) return []
      const recent = !temporary.value && latestPosition(work)
      const chapter = recent ? fromProgress(work) : work.chapters[0]?.id
      const next = work.chapters.find((c) => !c.read)
      const current = work.chapters.find((c) => c.id === chapter)
      const advance = current?.read && next && work.chapters.indexOf(next) > work.chapters.indexOf(current)
      return [
        {
          ...selection,
          work,
          link: readLink(work, advance ? next.id : chapter),
          action: advance ? '读下一章' : recent ? '继续读' : work.chapters.length > 1 ? '读第一章' : '读全文',
        },
      ]
    })
    .map((entry, i) => ({ ...entry, link: { ...entry.link, state: { issueLead: i === 0 } } })),
)
onMounted(issueVisit)
</script>
<template>
  <section class="front" aria-label="本期选读">
    <article
      v-for="({ work, image, category, quote, link, action }, i) in front"
      :key="work.id"
      :class="{ lead: i === 0 }"
    >
      <router-link :to="link" class="feature-main" :aria-label="'读《' + work.title + '》'">
        <Cover v-if="image && !options.pure" :source="image" :loading="i === 0 ? 'eager' : 'lazy'" />
        <div class="byline">{{ work.fandoms.join(' × ') || '原创连载' }} <span>·</span> {{ category }}</div>
        <h2>{{ work.title }}</h2>
        <p>{{ quote || work.excerpt }}</p>
      </router-link>
      <div class="credits">
        <router-link :to="link">{{ action }} <ArrowRight :size="16" /></router-link>
        <small
          >{{ work.author
          }}<template v-if="work.ai !== 'human'"> · {{ authorship[work.ai] }}</template></small
        >
        <button
          v-if="!temporary"
          :aria-label="'收藏《' + work.title + '》'"
          :aria-pressed="reacted('save', work.id)"
          @click="react('save', work.id)"
        >
          <BookmarkCheck v-if="reacted('save', work.id)" /><Bookmark v-else />
        </button>
      </div>
    </article>
    <p v-if="!front.length" class="empty">本期暂无可见选文</p>
    <router-link class="row listing" :to="{ path: '/', query: { tab: '发现' } }"
      >发现更多作品 <ArrowRight
    /></router-link>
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
}
.lead p {
  font-size: clamp(17px, 4.55vw, 20px);
}
.credits {
  display: flex;
  align-items: center;
  gap: clamp(9px, 3vw, 16px);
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
.credits small {
  flex: 1;
  font-size: 12px;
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
