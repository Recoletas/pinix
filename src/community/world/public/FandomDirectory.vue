<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref } from 'vue'
import { circleLink, matchesFandom, fandomName } from '../../../../community/fandoms.mjs'
import { directory, findCircle, blockedCircle, circleTerms, circleWorks } from './fandomDirectory'
const props = defineProps({ search: String, following: Boolean })
const query = ref('')
const term = computed(() => props.search ?? query.value)
const names = computed(() => circleTerms(term.value))
const joint = computed(() => names.value.length > 1)
const blocked = computed(() => names.value.some(blockedCircle))
const count = computed(() => circleWorks(names.value).length)
const category = ref('')
const categories = computed(() => [...new Set(directory.value.map((c) => c.category))])
const results = computed(() =>
  directory.value.filter(
    (c) =>
      (!props.following || c.following) &&
      (term.value || !category.value || c.category === category.value) &&
      matchesFandom(c.name, term.value),
  ),
)
const custom = computed(
  () =>
    !props.following &&
    !joint.value &&
    props.search === undefined &&
    !results.value.length &&
    !findCircle(term.value) &&
    !blockedCircle(term.value) &&
    fandomName(term.value),
)
</script>
<template>
  <section v-if="(!following && search === undefined) || results.length || joint" class="section circles">
    <label class="searchbox" v-if="search === undefined && !following">
      <InkIcon name="magnifying-glass" /><input
        type="search"
        v-model.trim="query"
        placeholder="搜原作或联动，如 HP × 柯南"
        aria-label="查找同人圈"
        maxlength="256"
      />
    </label>
    <small v-else-if="results.length">{{ following ? '关注的同人圈' : '同人圈' }}</small>
    <nav class="categories" v-if="!following && search === undefined && !term" aria-label="按原作类型筛选">
      <button
        v-for="tab of ['', ...categories]"
        :key="tab"
        :aria-pressed="category === tab"
        @click="category = tab"
      >
        {{ tab || '全部' }}
      </button>
    </nav>
    <small v-if="blocked">已屏蔽这个同人圈</small>
    <small v-else-if="names.length > 8">一篇作品最多关联 8 个同人圈</small>
    <router-link v-else-if="joint" class="circle-row" :to="circleLink(term)">
      <span class="spacer">
        <strong>{{ names.join(' × ') }}</strong>
        <small
          >{{
            search === undefined ? (count ? count + ' 篇联动' : '还没有联动作品') + ' · ' : ''
          }}写联动或发图画</small
        >
      </span>
      <InkIcon name="caret-right" />
    </router-link>
    <template v-else>
      <div :class="['circle-list', { compact: search !== undefined || following }]">
        <router-link v-for="c in results" :key="c.name" :to="circleLink(c.name)" class="circle-row">
          <span class="spacer"
            ><strong>{{ c.name }}</strong
            ><small>{{ c.category }}{{ c.works.length ? ' · ' + c.works.length + ' 篇' : '' }}</small></span
          >
          <InkIcon name="check" v-if="c.following && !following" class="link" aria-label="已关注" /><InkIcon name="caret-right" v-else />
        </router-link>
      </div>
      <router-link v-if="custom" class="row start-circle" :to="circleLink(custom)"
        ><InkIcon name="plus" /> 去「{{ custom }}」写同人</router-link
      >
      <small v-else-if="!following && !term">搜索完整名称，可以开一个新的同人圈。</small>
      <small v-else-if="!results.length">请输入作品名称</small>
    </template>
  </section>
</template>
<style scoped>
.circles {
  padding-block: 16px;
}
.categories {
  display: flex;
  gap: 18px;
  overflow: auto;
  scrollbar-width: none;
  margin-top: 12px;
}
.categories button {
  color: var(--text-secondary);
  white-space: nowrap;
  height: 40px;
  font-size: 14px;
}
.categories button[aria-pressed='true'] {
  color: var(--text-primary);
  font-weight: 600;
  border-bottom: 2px solid var(--accent);
}
.circle-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 132px), 1fr));
  column-gap: 20px;
  margin: 8px 0 18px;
}
.circle-row {
  display: flex;
  gap: 4px;
  align-items: center;
  min-height: 76px;
  border-bottom: 1px solid var(--border);
  padding: 10px 0;
}
.circle-row strong {
  overflow-wrap: anywhere;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.45;
}
.circle-row small {
  margin-top: 2px;
}
.circle-row svg {
  color: var(--text-muted);
  width: 15px;
  flex-shrink: 0;
}
.compact {
  display: flex;
  overflow: auto;
  scrollbar-width: none;
  margin-bottom: 0;
}
.compact .circle-row {
  flex: none;
  min-width: 112px;
  border: 0;
  max-width: 75%;
}
.start-circle {
  min-height: 44px;
  justify-content: flex-start;
  color: var(--accent);
}
</style>
