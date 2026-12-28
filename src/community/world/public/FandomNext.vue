<script setup>
import { computed } from 'vue'
import { circleLink, isVisual } from '../../../../community/fandoms.mjs'
import { data, readLink } from '../../shell/runtime/scope'
import { issueWorks } from '../../reading/public/readingChannels'
import Cover from '../../shell/ui/Cover.vue'

const props = defineProps({ row: { type: Object, required: true } })
const suggestions = computed(() => {
  const current = props.row
  const candidates = data.value.feed.filter(
    (w) =>
      w.world !== current.world &&
      (isVisual(w.kind) || ['world', 'side_story', 'fanfic_serial'].includes(w.kind)) &&
      w.fandoms?.some((name) => current.fandoms.includes(name)),
  )
  const picked = []
  const used = new Set()
  function pick(name) {
    const eligible = issueWorks(candidates.filter((w) => w.fandoms.includes(name) && !used.has(w.world)))
    const item = eligible.find((w) => !w.chapters.some((ch) => ch.read)) || eligible[0]
    if (item) {
      picked.push(item)
      used.add(item.world)
    }
  }
  for (const name of current.fandoms) {
    pick(name)
    if (picked.length === 2) break
  }
  if (picked.length === 1) pick(current.fandoms[0])
  return picked
})
</script>
<template>
  <section class="section more-works">
    <div class="meta">
      <span v-if="suggestions.length" class="spacer">更多故事</span>
      <router-link v-for="name in row.fandoms" :key="name" class="link" :to="circleLink(name)"
        >{{ name }} ›</router-link
      >
    </div>
    <router-link v-for="w in suggestions" :key="w.id" class="row" :data-offer="w.version" :to="readLink(w)">
      <div class="spacer">
        <strong>{{ w.title }}</strong>
        <p>{{ w.excerpt || w.author }}</p>
      </div>
      <Cover v-if="isVisual(w.kind)" :source="w.thumbnail || w.cover" loading="lazy" />
    </router-link>
  </section>
</template>
<style scoped>
.more-works {
  border-top: 6px solid var(--paper-fold);
  padding-block: 16px;
}
.meta {
  font-size: 14px;
  gap: 0 15px;
}
.meta a {
  line-height: 40px;
}
.more-works .row + .row { border-top: 1px solid var(--hairline-soft); }
.more-works .row {
  padding: 16px 0;
}
.more-works strong {
  font-size: 17px;
  font-weight: 600;
}
.more-works p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.75;
  margin-top: 5px;
  color: var(--text-secondary);
}
.more-works :deep(img) {
  width: 76px;
  height: 76px;
  border-radius: var(--control-radius);
}
</style>
