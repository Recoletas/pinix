<script setup>
import { computed, ref } from 'vue'
import { data, following } from '../shell/runtime/scope'
import { follow } from '../shell/runtime/actions'
import { kinds, modes } from '../../../community/content.mjs'
import Feature from '../reading/public/Feature.vue'
import InkIcon from '../shell/ui/InkIcon.vue'
const props = defineProps({ stories: Array, archive: Object, branch: Object })
defineEmits(['clear'])
const filter = ref(''),
  group = ref(''),
  form = ref(''),
  perspective = ref(''),
  collection = ref('')
const lists = computed(() =>
  data.value.lists.filter((l) => props.stories.some((item) => l.works.includes(item.id))),
)
const picked = computed(() => props.archive.objects.filter((o) => o.kind === 'person'))
const current = computed(() => {
  const list = lists.value.find((l) => l.id === collection.value)
  return props.stories.filter(
    (item) =>
      (!group.value || item.characters.includes(group.value)) &&
      (!filter.value || item.tags.includes(filter.value)) &&
      (!form.value || item.kind === form.value) &&
      (!perspective.value || item.mode === perspective.value) &&
      (!list || list.works.includes(item.id)),
  )
})
</script>
<template>
  <section v-if="stories.length || branch" class="world-works">
    <div class="section">
      <div v-if="branch" class="row">
        <strong>这条分支</strong><button @click="$emit('clear')">全部作品</button>
      </div>
      <h2 v-else>作品</h2>
      <details v-if="stories.length > 2 && !branch">
        <summary>
          <InkIcon name="sliders-horizontal" />筛选
          <small>{{
            [group && '已选人物', filter, kinds[form], modes[perspective]].filter(Boolean).join(' · ')
          }}</small>
        </summary>
        <div class="pair">
          <select v-model="group" aria-label="按人物">
            <option value="">全部人物</option>
            <option v-for="o in picked" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
          <select v-model="filter" aria-label="按标签">
            <option value="">全部标签</option>
            <option v-for="t in new Set(stories.flatMap((c) => c.tags))" :key="t">{{ t }}</option>
          </select>
          <select v-if="stories.length" v-model="form" aria-label="按体裁">
            <option value="">全部体裁</option>
            <option v-for="k in new Set(stories.map((c) => c.kind))" :value="k" :key="k">
              {{ kinds[k] }}
            </option>
          </select>
          <select v-if="stories.length" v-model="perspective" aria-label="按视角与写法">
            <option value="">全部视角与写法</option>
            <option v-for="k in new Set(stories.map((c) => c.mode))" :value="k" :key="k">
              {{ modes[k] }}
            </option>
          </select>
          <select v-if="lists.length" v-model="collection" aria-label="按合集">
            <option value="">全部合集</option>
            <option v-for="l in lists" :value="l.id" :key="l.id">{{ l.title }}</option>
          </select>
        </div>
      </details>
      <button v-if="filter" class="link" @click="follow('tag', filter)">
        {{ following('tag', filter) ? '已关注' : '关注' }} #{{ filter }}
      </button>
    </div>
    <Feature v-for="item in current" :key="item.id" :item="item" inside />
    <p v-if="!current.length" class="empty">没有符合条件的作品。</p>
  </section>
</template>
<style scoped>
.world-works {
  border-top: 1px solid var(--hairline-soft);
}
.world-works .section {
  position: relative;
  padding-block: 6px 0;
}
.world-works h2 {
  font: 700 20px/44px var(--book-type);
}
summary {
  position: absolute;
  inset: 6px var(--gutter) auto auto;
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  max-width: 68%;
  font-size: 14px;
  color: var(--text-secondary);
  white-space: nowrap;
  list-style: none;
  cursor: pointer;
}
summary::-webkit-details-marker { display: none; }
summary svg { width: 17px; height: 17px; flex: none; }
summary small { overflow: hidden; text-overflow: ellipsis; }
details[open] summary { color: var(--text-primary); }
.pair {
  padding-block: 6px;
  gap: 10px;
}
.pair select {
  min-width: 0;
  width: 100%;
}
</style>
