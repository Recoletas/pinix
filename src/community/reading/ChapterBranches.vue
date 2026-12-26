<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { data, readLink } from '../shell/runtime/scope'
import { authorship, kinds } from '../../../community/content.mjs'
import { plots } from '../../../community/discovery.mjs'
import Cover from '../shell/ui/Cover.vue'

const props = defineProps({ row: { type: Object, required: true } })
const expanded = ref(!!history.state?.offer?.expanded)
function origin(item) {
  return props.row.branchPoints ? props.row.branchPoints[item.id] : item.plot?.paragraph
}
const siblings = computed(() => {
  const { row } = props
  const hits = row.siblingIds && new Set(row.siblingIds)
  const rank = (s) => {
    if (s.plot?.kind === 'continuation' && origin(s) === row.paragraphs.length - 1) return 4
    return s.featured ? 3 : s.plot?.kind === 'continuation' ? 2 : s.plot ? 1 : 0
  }
  return data.value.feed
    .filter((s) =>
      hits
        ? hits.has(s.id)
        : s.parent?.id === row.id &&
          s.parent.version === row.version &&
          (s.plot?.chapter || s.parent.chapter) === row.chapter,
    )
    .sort((a, b) => rank(b) - rank(a))
})
defineExpose({ siblings })
function destination(item) {
  const link = readLink(item)
  if (!item.plot) return link
  const { id, chapter, version } = props.row
  const paragraph = origin(item)
  return { ...link, state: { storySource: { id, chapter, version, paragraph } } }
}
</script>
<template>
  <section v-if="siblings.length" class="section continuation" aria-label="从这里接着读">
    <h2>接着读</h2>
    <router-link
      v-for="item in expanded ? siblings : siblings.slice(0, 3)"
      :key="item.id"
      :to="destination(item)"
      :data-offer="item.version"
      class="response"
      :class="{ art: item.plot?.kind === 'scene_art' }"
    >
      <div class="story">
        <small>{{ plots[item.plot?.kind] || kinds[item.kind] }}</small>
        <h3>{{ item.title }}</h3>
        <p v-if="item.excerpt">{{ item.excerpt }}</p>
        <div class="byline">
          {{ item.author }}<template v-if="item.ai !== 'human'"> · {{ authorship[item.ai] }}</template>
        </div>
      </div>
      <Cover v-if="item.cover" :source="item.thumbnail || item.cover" loading="lazy" />
      <InkIcon v-else name="arrow-right" :size="18" />
    </router-link>
    <button class="link" v-if="siblings.length > 3" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? '收起' : '全部 ' + siblings.length + ' 篇' }}
    </button>
  </section>
</template>
<style scoped>
.pinix .continuation {
  padding-block: 16px 14px;
  border-top: 6px solid var(--paper-fold);
}
.continuation h2 {
  font: 730 21px/1.5 var(--book-type);
}
.response {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-block: 20px 18px;
}
.response + .response {
  border-top: 1px solid var(--hairline-soft);
}
.story {
  flex: 1;
  min-width: 0;
}
.response h3 {
  font: 670 18px/1.54 var(--book-type);
  margin: 3px 0 6px;
}
.response img {
  width: 31%;
  aspect-ratio: 4 / 5;
  border-radius: 5px;
}
.response svg {
  color: var(--text-secondary);
}
.response.art {
  flex-direction: row-reverse;
  align-items: flex-start;
}
.art img {
  width: 37%;
  aspect-ratio: 1;
  border-radius: 8px;
}
.response p {
  font: 16px/1.72 var(--prose);
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-break: strict;
  text-spacing-trim: trim-start;
}
.art p {
  font: 14px/1.6 var(--font-interface);
  color: var(--text-secondary);
  -webkit-line-clamp: 2;
}
.byline {
  margin-top: 12px;
  color: var(--text-secondary);
  font-size: 12px;
}
</style>
