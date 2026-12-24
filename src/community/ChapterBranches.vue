<script setup>
import InkIcon from './InkIcon.vue'
import { computed, ref } from 'vue'
import { data, readLink } from './state'
import { authorship, kinds } from '../../community/content.mjs'
import { plots } from '../../community/discovery.mjs'
import Cover from './Cover.vue'

const props = defineProps({ row: { type: Object, required: true } })
const expanded = ref(false)
const siblings = computed(() => {
  const { row } = props
  const hits = row.siblingIds && new Set(row.siblingIds)
  const rank = (s) => (s.plot?.kind === 'scene_art' ? 3 : s.featured ? 2 : s.plot ? 1 : 0)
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
  const { id, chapter, version, branchPoints } = props.row
  const paragraph = branchPoints ? branchPoints[item.id] : item.plot.paragraph
  return { ...link, state: { storySource: { id, chapter, version, paragraph } } }
}
</script>
<template>
  <section v-if="siblings.length" class="section continuation" aria-label="从这里接着读">
    <router-link
      v-for="(item, i) in expanded ? siblings : siblings.slice(0, 3)"
      :key="item.id"
      :to="destination(item)"
      class="response"
      :class="{ art: item.plot?.kind === 'scene_art' && i === 0 }"
    >
      <Cover v-if="item.cover" :source="item.cover" loading="lazy" />
      <div class="byline">
        {{ plots[item.plot?.kind] || kinds[item.kind]
        }}<small
          >{{ item.author
          }}<template v-if="item.ai !== 'human'"> · {{ authorship[item.ai] }}</template></small
        >
      </div>
      <h2>{{ item.title }} <InkIcon name="arrow-right" :size="18" /></h2>
      <p>{{ item.excerpt }}</p>
    </router-link>
    <button class="link" v-if="siblings.length > 3" @click="expanded = !expanded">
      {{ expanded ? '收起' : '全部 ' + siblings.length + ' 篇' }}
    </button>
  </section>
</template>
<style scoped>
.pinix .continuation {
  padding-block: 0;
}
.response {
  display: flow-root;
  margin-top: 20px;
  padding-block: 20px 7px;
  border-top: 1px solid var(--hairline-soft);
}
.response img {
  width: 26%;
  aspect-ratio: 1;
  float: right;
  margin-left: 12px;
  border-radius: 7px;
}
.response.art img {
  width: 100%;
  max-height: 52dvh;
  aspect-ratio: 3/2;
  object-fit: contain;
  float: none;
  margin: 0 0 14px;
  border-radius: 10px;
}
.response.art {
  border: 0;
  padding-top: 6px;
}
.byline {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--accent);
  font-size: 13px;
}
.byline small {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.response h2 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 6px;
  font-size: 20px;
}
.response h2 svg {
  color: var(--text-secondary);
  flex-shrink: 0;
}
.response p {
  font: 16px/1.87 var(--font-body);
  text-wrap: pretty;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-break: strict;
  text-spacing-trim: trim-start;
}
</style>
