<script setup>
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Search, X } from 'lucide-vue-next'
import { matchesFandom } from '../../community/fandoms.mjs'
import { stories, catalogue } from './issue'
import { shelf, resume } from './shelf'
const route = useRoute()
const router = useRouter()
const explore = route.path === '/explore'
const input = ref(null)
const query = computed({
  get: () => String(route.query.q || ''),
  set: (q) => router.replace({ query: q ? { q } : {} }),
})
const saved = computed(() => route.query.tab === 'saved')
const recent = computed(() =>
  Object.keys(shelf.recent).sort((a, b) => shelf.recent[b].time - shelf.recent[a].time),
)
const results = computed(() => {
  if (!explore) return (saved.value ? shelf.saved : recent.value).map((id) => stories[id]).filter(Boolean)
  const q = query.value.trim().toLowerCase()
  return catalogue.filter(
    (p) =>
      !q ||
      [p.title, p.world, p.author, ...p.tags].some((t) => t.toLowerCase().includes(q)) ||
      p.world.split(' × ').some((name) => matchesFandom(name, q)),
  )
})
function clearSearch() {
  query.value = ''
  input.value.focus()
}
function focus() {
  if (route.query.search) nextTick(() => input.value?.focus())
}
onMounted(focus)
watch(() => route.query.search, focus)
function position(item) {
  const state = shelf.recent[item.id]
  if (!state || saved.value || explore) return ''
  return state.done ? '已读完' : item.lines[state.line]
}
</script>
<template>
  <main class="narrow library">
    <h1>{{ explore ? '探索' : '书架' }}</h1>
    <label v-if="explore" class="searchbox">
      <Search />
      <input
        ref="input"
        type="search"
        placeholder="搜索篇名、原作或人物"
        v-model="query"
        aria-label="搜索篇名、原作或人物"
      />
      <button v-if="query" aria-label="清空搜索" @click="clearSearch">
        <X />
      </button>
    </label>
    <nav v-else class="shelf-tabs" aria-label="书架">
      <button :aria-pressed="!saved" @click="router.replace('/shelf')">最近阅读</button>
      <button :aria-pressed="saved" @click="router.replace('/shelf?tab=saved')">我的收藏</button>
    </nav>
    <router-link v-for="item in results" :key="item.id" :to="resume(item.id)" class="book">
      <span>
        <small>{{ item.world }} · {{ item.number || item.form }}</small>
        <strong>{{ item.title }}</strong>
        <span v-if="position(item)" class="last-line">{{ position(item) }}</span> </span
      ><ChevronRight />
    </router-link>
    <div v-if="!results.length" class="empty">
      <p>
        {{
          explore
            ? '没有找到相关篇目'
            : saved
              ? '点一下书签，把想读的篇目留在这里。'
              : '读过的故事会留在这里。'
        }}
      </p>
      <router-link class="more-link" to="/">本期选读<ChevronRight /></router-link>
    </div>
  </main>
</template>
