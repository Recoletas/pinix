<script setup>
import { storyWorld } from './public/readingChannels'
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PullRefresh, showConfirmDialog } from 'vant'
import { data, me, following } from '../shell/runtime/scope'
import { refresh } from '../shell/runtime/session'
import { write, follow, send } from '../shell/runtime/actions'
import { drafts as submissionDrafts } from '../studio/public/drafts'
import Feature from './public/Feature.vue'
import Bookshelf from './Bookshelf.vue'
import Cover from '../shell/ui/Cover.vue'
const route = useRoute(),
  router = useRouter()
const shelf = route.path === '/shelf',
  profile = route.params.user
const groups = shelf
  ? ['书架', '浏览记录', '合集', '创作', '草稿']
  : profile
    ? ['作品', '参与的世界', '合集']
    : []
const tab = computed(() => (groups.includes(route.query.tab) ? route.query.tab : groups[0]))
const loading = ref(false)
const limit = ref(12)
const all = computed(() => data.value.feed)
const author = computed(
  () =>
    all.value.find((row) => row.authorId === profile)?.author ||
    data.value.people?.find((p) => p.id === profile)?.name,
)
const worlds = computed(() => all.value.filter(storyWorld))
const allLists = computed(() =>
  data.value.lists.filter((l) =>
    profile ? l.owner === profile : l.owner === me.value?.id || following('list', l.id),
  ),
)
const selectedList = computed(() => data.value.lists.find((l) => l.id === route.query.list))
const allDrafts = computed(() => {
  const map = new Map((data.value.drafts || []).map((d) => [d.id, d]))
  for (const local of submissionDrafts().summaries()) {
    const existing = map.get(local.id)
    if (!existing || local.dirty) {
      map.set(local.id, { ...(existing || {}), ...local })
    }
  }
  return [...map.values()].sort((a, b) => Number(b.date || 0) - Number(a.date || 0))
})
const results = computed(() => {
  if (selectedList.value) return all.value.filter((w) => selectedList.value.works.includes(w.id))
  if (profile) {
    const works = all.value.filter((w) => w.authorId === profile)
    if (tab.value === '参与的世界')
      return worlds.value.filter((w) => works.some((item) => item.world === w.id))
    return works
  }
  if (tab.value === '创作') return all.value.filter((w) => w.authorId === me.value?.id)
  return []
})
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}

watch(tab, () => {
  limit.value = 12
})
function change(label) {
  if (label === tab.value) return
  router.replace({ path: route.path, query: { ...route.query, tab: label } })
  window.scrollTo({ top: 0, behavior: 'instant' })
}
async function removeDraft(draft) {
  const confirmed = await showConfirmDialog({
    title: '删除草稿',
    message: '删除《' + (draft.title || '未命名') + '》的草稿？已发布的版本会保留。',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  }).then(
    () => true,
    () => false,
  )
  if (!confirmed) return
  if (draft.localOnly) {
    submissionDrafts().remove(draft.id)
    data.value = { ...data.value, drafts: (data.value.drafts || []).filter((d) => d.id !== draft.id) }
    return
  }
  if (await send('/drafts/remove', { id: draft.id, revision: draft.revision }, '草稿已删除')) {
    submissionDrafts().remove(draft.id)
    data.value = { ...data.value }
  }
}
function openList(list) {
  router.push({ path: route.path, query: { list: list.id } })
}
</script>
<template>
  <Bookshelf v-if="shelf && !selectedList && ['书架', '浏览记录'].includes(tab)" :tab="tab" />
  <main v-else>
    <div v-if="profile" class="row section">
      <h1>{{ author || (profile === me?.id ? me.name : '读者') }}</h1>
      <button v-if="profile !== me?.id" class="subtle" @click="follow('author', profile)">
        {{ following('author', profile) ? '已关注' : '关注' }}
      </button>
    </div>
    <header v-if="shelf" class="bar">
      <router-link
        class="shelf-back"
        :to="tab === '合集' || selectedList ? '/shelf' : '/writing'"
        aria-label="返回"
        ><InkIcon name="caret-left"
      /></router-link>
      <strong>{{ selectedList ? '合集' : tab === '创作' ? '已发布' : tab }}</strong>
    </header>
    <header v-if="selectedList" class="section row">
      <button @click="router.back()">{{ selectedList.title }} <InkIcon name="x" /></button>
      <button class="subtle" v-if="selectedList.owner !== me?.id" @click="follow('list', selectedList.id)">
        {{ following('list', selectedList.id) ? '已关注' : '关注合集' }}
      </button>
    </header>
    <nav v-else-if="profile" class="line-tabs section" aria-label="分栏">
      <button v-for="label in groups" :key="label" :aria-pressed="tab === label" @click="change(label)">
        {{ label }}
      </button>
    </nav>
    <div v-if="tab === '合集' && !selectedList">
      <button class="row listing" v-for="list in allLists" :key="list.id" @click="openList(list)">
        {{ list.title }}<span>{{ list.works.length }} 篇 ›</span>
      </button>
      <p v-if="!allLists.length" class="empty">暂无公开合集</p>
    </div>
    <section v-else-if="shelf && tab === '草稿'" class="section">
      <div class="row listing" v-for="draft in allDrafts" :key="draft.id">
        <button class="row spacer" @click="write({ draft })">
          <strong>{{ draft.title || '未命名' }}</strong
          ><small>{{ draft.dirty ? '本地待同步 ›' : '继续写 ›' }}</small>
        </button>
        <button class="quiet" @click="removeDraft(draft)" aria-label="删除草稿">
          <InkIcon name="trash" />
        </button>
      </div>
      <p v-if="!allDrafts.length" class="quiet">
        {{ me ? '未发布的草稿会保存在这里。' : '登录后可以跨设备继续写。' }}
      </p>
      <button class="action" @click="write()"><InkIcon name="plus" />新建草稿</button>
    </section>
    <PullRefresh
      v-else
      v-model="loading"
      @refresh="reload"
      pulling-text="下拉刷新"
      loosing-text="松开刷新"
      loading-text="刷新中"
    >
      <template v-for="w in results.slice(0, limit)" :key="w.id">
        <router-link v-if="tab === '参与的世界'" :to="'/world/' + w.id" class="cover section">
          <Cover :source="w.thumbnail || w.cover" loading="lazy" />
          <h1>{{ w.title }}</h1>
          <p>{{ w.excerpt }}</p>
        </router-link>

        <Feature v-else :item="w" />
      </template>
      <div class="empty" v-if="!results.length">
        <span>这里还没有内容</span>
        <button class="quiet" @click="router.push('/worlds')">
          逛逛世界 <InkIcon name="caret-right" />
        </button>
      </div>
      <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
      <button v-else-if="results.length" class="listing quiet" @click="reload">
        <InkIcon name="arrows-clockwise" />刷新
      </button>
    </PullRefresh>
  </main>
</template>
<style scoped>
.shelf-back {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
}
</style>
