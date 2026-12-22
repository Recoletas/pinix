<script setup>
import { computed } from 'vue'
import { Swipe, SwipeItem } from 'vant'
import { data } from './state'
import Feature from './Feature.vue'
const { row } = defineProps({ row: { type: Object, required: true } })
const siblings = computed(() => {
  if (Array.isArray(row?.siblingIds)) {
    const allowed = new Set(row.siblingIds)
    return data.value.feed.filter((item) => allowed.has(item.id))
  }
  return data.value.feed.filter(
    (item) =>
      item.parent?.id === row.id &&
      item.parent.version === row.version &&
      item.parent.chapter === row.chapter,
  )
})
</script>
<template>
  <section v-if="siblings.length" class="section continuation">
    <div class="row">
      <small>{{ row.kind === 'prompt' ? '接写' : '从这一章分出的故事' }}</small>
      <router-link
        v-if="siblings.length > 1"
        class="quiet"
        :to="{
          path: '/world/' + row.world,
          query: { tab: '二创', parent: row.id, chapter: row.chapter, v: row.version },
        }"
        >全部 {{ siblings.length }} 篇 ›</router-link
      >
    </div>
    <Swipe :loop="false" :show-indicators="siblings.length > 1">
      <SwipeItem v-for="s in siblings" :key="s.id"><Feature :item="s" mini /></SwipeItem>
    </Swipe>
  </section>
</template>
<style scoped>
.continuation {
  margin-bottom: 20px;
}
.continuation .van-swipe-item {
  padding: 8px 1px 35px;
}
</style>
