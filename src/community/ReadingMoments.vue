<script setup>
import { computed, ref } from 'vue'
import { ArrowRight, ChevronRight, MapPin } from 'lucide-vue-next'
import { data, options, readLink } from './state'
import { kinds, authorship } from '../../community/content.mjs'
import { readingMoments } from './readingMoments'
import { selection } from './readingChannels'
import Cover from './Cover.vue'

const limit = ref(5)
const moments = computed(() => readingMoments(data.value).map((m, i) => ({ ...m, art: preview(m, i) })))
function source({ work, chapter, paragraph }) {
  const target = readLink(work, chapter?.id || work.chapters[0]?.id, work.version)
  if (paragraph != null) target.query.p = paragraph
  return target
}
function preview(m, i) {
  if (options.pure) return
  const reply = m.response
  if (reply?.thumbnail || reply?.cover) {
    return { image: reply.thumbnail || reply.cover, to: readLink(reply), label: reply.title }
  }
  if (m.picture) {
    const to = source(m)
    to.query.picture = m.picture.placement
    return { image: m.picture.thumbnail, to, label: '查看段后插图' }
  }
  if (!i && !m.chapter) {
    const image = m.work.thumbnail || m.work.cover || selection(m.work)?.image
    if (image) return { image, to: source(m), label: '阅读' + m.work.title }
  }
}
</script>
<template>
  <section class="moments">
    <article v-for="(m, i) in moments.slice(0, limit)" :key="m.work.version" class="moment">
      <router-link class="moment-work" :to="'/world/' + m.work.id">
        {{ m.work.title }} <ChevronRight />
      </router-link>
      <router-link v-if="m.art" :to="m.art.to" class="moment-art" :aria-label="m.art.label">
        <Cover :source="m.art.image" :loading="i ? 'lazy' : 'eager'" />
      </router-link>
      <router-link class="moment-source" :to="m.entry ? '/world/' + m.work.id + '/' + m.entry.id : source(m)">
        <h2 v-if="m.entry">{{ m.entry.name }}<ChevronRight /></h2>
        <p>{{ m.text }}</p>
        <small
          >{{ m.chapter?.title || m.work.author }} ·
          {{ m.entry ? '世界档案' : m.chapter ? '原文' : '作品节选' }}</small
        >
      </router-link>
      <router-link v-if="m.response" class="response-credit" :to="readLink(m.response)">
        <span>{{ m.response.title }}<ChevronRight /></span>
        <small>{{ kinds[m.response.kind] }} · {{ m.response.author
          }}<template v-if="m.response.ai !== 'human'"> · {{ authorship[m.response.ai] }}</template></small>
      </router-link>
      <div class="references">
        <router-link
          v-for="obj in m.links.slice(0, 2)"
          :key="obj.id"
          :to="'/world/' + m.work.id + '/' + obj.id"
        >
          <MapPin v-if="obj.kind === 'place'" />{{ obj.name }}
        </router-link>
        <router-link class="return" :to="source(m)"
          >{{ m.paragraph != null ? '回到原句' : m.chapter ? '回到本章' : '开始读' }}<ArrowRight
        /></router-link>
      </div>
    </article>
    <button class="quiet" v-if="limit < moments.length" @click="limit += 5">继续浏览</button>
    <router-link v-if="moments.length" class="row" to="/worlds?tab=世界"
      >去看更多世界<ChevronRight
    /></router-link>
    <div v-else class="empty">
      读过的片段和相关人物、地点会出现在这里。
      <router-link class="link" to="/worlds?tab=书库">到书库选一本 <ArrowRight /></router-link>
    </div>
  </section>
</template>
<style scoped>
.moments {
  padding: 0 var(--gutter);
}
.moment {
  padding: 14px 0 22px;
  border-bottom: 1px solid var(--hairline-soft);
}
.moment:first-child {
  padding-top: 0;
}
.moment-work,
.references a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  gap: 4px;
}
.moment-work {
  font-weight: 600;
  font-size: 15px;
}
.moment svg {
  width: 16px;
  height: 16px;
}
.moment-work svg,
.moment-source svg {
  color: var(--text-secondary);
}
.moment-art {
  display: block;
}
.moment-art img {
  width: 100%;
  aspect-ratio: 2;
  max-height: 270px;
  border-radius: 8px;
  margin: 4px 0 8px;
}
.moment-source {
  display: block;
  margin: 6px 0;
}
.moment-source p {
  font: 400 clamp(17px, 4.5vw, 20px)/1.95 var(--font-body);
  text-wrap: pretty;
  white-space: pre-line;
  line-break: strict;
  text-spacing-trim: trim-start;
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.moment-source h2 {
  margin-bottom: 8px;
}
.moment-source small {
  margin-top: 12px;
  font-size: 12px;
}
.response-credit {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0 10px;
  color: var(--accent);
  min-height: 44px;
}
.response-credit small { font-size: 12px; }
.references {
  display: flex;
  flex-wrap: wrap;
  gap: 0 18px;
  font-size: 14px;
  color: var(--accent);
}
.references .return {
  margin-left: auto;
  white-space: nowrap;
}
.moments > .row {
  min-height: 60px;
  font-size: 14px;
  color: var(--text-secondary);
}
</style>
