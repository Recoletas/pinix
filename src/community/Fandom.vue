<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { Check, Plus, PenLine, Image, SlidersHorizontal, X } from 'lucide-vue-next'
import { isVisual, circleLink, matchesFandom } from '../../community/fandoms.mjs'
import { findCircle, blockedCircle, circleTerms, circleWorks } from './fandomDirectory'
import { follow, following, write, send } from './state'
import Feature from './Feature.vue'
const route = useRoute()
const names = computed(() => circleTerms(route.params.name))
const joint = computed(() => names.value.length > 1)
const hidden = computed(() => names.value.map(blockedCircle).find(Boolean))
const name = computed(() => names.value.join(' × '))
const circle = computed(() => !joint.value && findCircle(name.value))
const all = computed(() => circleWorks(names.value))
const tab = ref('全部'),
  term = ref(''),
  filter = ref(false),
  sort = ref('最新'),
  limit = ref(12)
const active = computed(() => following('fandom', name.value))
const labels = computed(() => {
  const tags = new Set()
  for (const item of all.value) {
    for (const value of [...item.fandoms, ...item.tags]) {
      if (!names.value.includes(value)) tags.add(value)
    }
  }
  return [...tags].slice(0, 12)
})
const list = computed(() => {
  const token = term.value.trim().toLocaleLowerCase()
  return all.value
    .filter((w) => {
      if (tab.value === '图画' && !isVisual(w.kind)) return false
      if (tab.value === '文字' && isVisual(w.kind)) return false
      if (tab.value === '联动' && w.fandoms.length < 2) return false
      return (
        !token ||
        w.fandoms.some((n) => !names.value.includes(n) && matchesFandom(n, token)) ||
        [
          w.title,
          w.excerpt,
          w.author,
          ...w.tags,
          ...(w.cast || []).flatMap((p) => [p.name, ...(p.aliases || [])]),
        ].some((s) => s?.toLocaleLowerCase().includes(token))
      )
    })
    .sort((a, b) => (sort.value === '喜欢' && b.likes - a.likes) || new Date(b.date) - new Date(a.date))
})
function selectTab(name, reset = false) {
  tab.value = name
  limit.value = 12
  if (reset) term.value = ''
}
function create(kind, prompt = '') {
  write({ kind, fandoms: [...names.value], prompt, intent: isVisual(kind) ? 'upload' : '' })
}
</script>
<template>
  <div v-if="hidden" class="empty">
    已屏蔽「{{ hidden.id }}」同人<button
      class="link"
      @click="send('/block', { type: 'fandom', id: hidden.id, active: false }, '已恢复')"
    >
      恢复显示
    </button>
  </div>
  <div v-else-if="names.length > 8" class="empty">一篇作品最多关联 8 个同人圈</div>
  <main v-else-if="name">
    <section class="section hub">
      <div class="row">
        <h1 class="spacer" :class="{ joint }">{{ name }}</h1>
        <button v-if="!joint" class="subtle" @click="follow('fandom', name)" :aria-pressed="active">
          <Check v-if="active" /><Plus v-else />{{ active ? '已关注' : '关注' }}
        </button>
      </div>
      <small v-if="joint">{{ all.length ? all.length + ' 篇联动' : '还没有联动作品' }}</small>
      <small v-else
        >{{ circle?.category || '读者创建' }} · {{ all.length ? all.length + ' 篇同人' : '同人创作' }}</small
      >
      <div class="actions-line">
        <button class="action" @click="create('world')"><PenLine />{{ joint ? '写联动' : '写同人' }}</button>
        <button class="subtle" @click="create('illustration')"><Image />发图画</button>
      </div>
    </section>
    <template v-if="all.length">
      <nav class="line-tabs section" aria-label="同人作品">
        <button
          v-for="t in joint ? ['全部', '文字', '图画'] : ['全部', '文字', '图画', '联动']"
          :key="t"
          :aria-pressed="tab === t"
          @click="selectTab(t)"
        >
          {{ t }}
        </button>
        <button class="filter" :aria-expanded="filter" aria-label="筛选圈内作品" @click="filter = !filter">
          <SlidersHorizontal />
        </button>
      </nav>
      <div v-if="filter || term" class="section row">
        <label class="searchbox spacer"
          ><input type="search" v-model="term" placeholder="作品、角色或标签" aria-label="圈内搜索" /><button
            v-if="term"
            @click="term = ''"
            aria-label="清空"
          >
            <X /></button
        ></label>
        <select class="simple" aria-label="排序" v-model="sort">
          <option>最新</option>
          <option>喜欢</option>
        </select>
      </div>
      <div v-if="filter && labels.length" class="section filter-labels">
        <button
          v-for="tag in labels"
          :key="tag"
          :aria-pressed="term === tag"
          @click="term = term === tag ? '' : tag"
        >
          {{ tag }}
        </button>
      </div>
      <template v-for="work in list.slice(0, limit)" :key="work.id">
        <div v-if="work.fandoms.length > names.length" class="cross">
          <router-link
            v-for="other in work.fandoms.filter((n) => !names.includes(n))"
            :key="other"
            :to="circleLink(other)"
            >联动 · {{ other }} ›</router-link
          >
        </div>
        <Feature :item="work" inside />
      </template>
      <button v-if="list.length > limit" class="listing quiet" @click="limit += 12">继续浏览</button>
      <div v-if="!list.length" class="empty">
        没有符合条件的作品<button class="link" @click="selectTab('全部', true)">查看全部</button>
      </div>
    </template>
    <section v-if="circle?.prompt" class="section idea">
      <small>写作题</small>
      <p>{{ circle.prompt }}</p>
      <button class="link" @click="create('world', circle.prompt)">用这个题目起稿 ›</button>
    </section>
    <p v-else-if="!all.length && !joint" class="section muted">
      第一篇同人发布后，可以在探索的「世界」里找到这个圈子。
    </p>
  </main>
  <div v-else class="empty">未找到这个同人圈</div>
</template>
<style scoped>
.filter-labels {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 16px;
  padding-top: 0;
}
.filter-labels button {
  color: var(--text-secondary);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.filter-labels button[aria-pressed='true'] {
  color: var(--accent);
  font-weight: 600;
}
.hub h1 {
  overflow-wrap: anywhere;
  font-family: var(--font-display);
  font-size: 27px;
}
.hub .joint {
  font-size: clamp(20px, 6.2vw, 24px);
  text-wrap: balance;
}
.hub .row {
  gap: 12px;
}
.actions-line {
  display: flex;
  gap: 12px;
  margin: 20px 0 4px;
}
.actions-line button {
  flex: 1;
}
.filter {
  margin-left: auto;
}
.idea {
  border-top: 1px solid var(--hairline-soft);
}
.idea p {
  margin: 14px 0 8px;
  line-height: 1.9;
  font-size: 18px;
  font-family: var(--font-display);
}
.cross {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin: 10px var(--gutter) -10px;
  font-size: 13px;
  color: var(--text-secondary);
}
.cross a {
  line-height: 44px;
}
</style>
