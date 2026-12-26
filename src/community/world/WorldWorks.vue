<script setup>
import { computed, ref } from 'vue'
import { data, following } from '../shell/runtime/scope'
import { follow } from '../shell/runtime/actions'
import { kinds, modes } from '../../../community/content.mjs'
import Feature from '../reading/public/Feature.vue'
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
          筛选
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
  margin-top: 18px;
}
.world-works h2 {
  font-size: 17px;
}
summary {
  padding: 12px 0;
  cursor: pointer;
}
.pair {
  gap: 10px;
}
.pair select {
  min-width: 0;
  width: 100%;
}
</style>
