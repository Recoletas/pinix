<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PullRefresh } from 'vant'
import { data, temporary } from '../shell/runtime/scope'
import { follow } from '../shell/runtime/actions'
import { refresh } from '../shell/runtime/session'
import { channelOf, follows, lastRead, recommendations, inCatalogue, classicalSelection } from './public/readingChannels'
import FrontIssue from './FrontIssue.vue'
import Feature from './public/Feature.vue'

const route = useRoute()
const channel = computed(() => channelOf(route))
const feed = computed(() => data.value.feed)
const worlds = computed(() => feed.value.filter((w) => w.kind === 'world' && inCatalogue(w)))
const newest = (a, b) => Date.parse(b.date) - Date.parse(a.date)
const current = computed(() => {
  if (channel.value !== '推荐' || temporary.value) return
  let time = 0,
    latest
  for (const work of feed.value) {
    if (!inCatalogue(work) || work.less || !work.chapters.some((c) => !c.read)) continue
    const read = lastRead(work)
    if (read > time) {
      latest = work
      time = read
    }
  }
  return latest
})

const results = computed(() => {
  if (channel.value === '关注') return feed.value.filter(follows).sort(newest)
  const issue = recommendations(feed.value.filter((w) => !classicalSelection(w)))
  // A book already on the cover resumes there. Otherwise it gets its own line.
  return issue[0] === current.value ? issue : issue.filter((w) => w !== current.value)
})
const limit = ref(12),
  loading = ref(false)
watch(
  () => route.fullPath,
  () => {
    limit.value = 12
  },
)
async function reload() {
  try {
    await refresh()
  } finally {
    loading.value = false
  }
}
</script>
<template>
  <main>
    <router-link v-if="temporary" class="row section muted" to="/settings"
      >临时阅读 · 返回日常书架<InkIcon name="caret-right"
    /></router-link>
    <PullRefresh
      v-model="loading"
      @refresh="reload"
      pulling-text="下拉刷新"
      loosing-text="松开刷新"
      loading-text="刷新中"
    >
      <section v-if="channel === '关注' && !results.length" class="section following">
        <h2>想看谁的更新？</h2>
        <p>关注作品、作者或同人圈，更新会按时间排在这里。</p>
        <div class="row" v-for="w in worlds.slice(0, 3)" :key="w.id">
          <router-link :to="'/world/' + w.id"
            ><strong>{{ w.title }}</strong
            ><small>{{ w.fandoms.join(' × ') || w.author }}</small></router-link
          >
          <button class="link" :aria-label="'关注《' + w.title + '》'" @click="follow('world', w.id)">
            关注
          </button>
        </div>
        <router-link class="row link" to="/worlds">浏览世界<InkIcon name="caret-right" /></router-link>
      </section>
      <template v-else>
        <FrontIssue :key="data.self?.id || temporary || 'guest'" v-if="channel === '推荐'" :items="results" :limit="limit" :current="current" />

        <template v-else>
          <Feature v-for="w of results.slice(0, limit)" :key="w.id" :item="w" reading updates />
        </template>
        <p v-if="!results.length && !current" class="empty">没有符合条件的作品</p>
        <button class="listing quiet" v-if="limit < results.length" @click="limit += 12">继续浏览</button>
        <button class="listing quiet" v-else-if="results.length && channel === '关注'" @click="reload">
          <InkIcon name="arrows-clockwise" />刷新
        </button>
      </template>
    </PullRefresh>
  </main>
</template>
<style scoped>
.following {
  padding-block: 36px;
}
.following p {
  color: var(--text-secondary);
  margin: 8px 0 16px;
}
.following .row {
  padding: 16px 0;
}
.following div.row {
  border-bottom: 1px solid var(--hairline-soft);
}
.following small {
  margin-top: 3px;
}
</style>
