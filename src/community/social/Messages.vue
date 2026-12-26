<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { me, data, readLink } from '../shell/runtime/scope'
import { refresh, api } from '../shell/runtime/session'
import { notice } from '../shell/runtime/navigation'
import { send, signedIn } from '../shell/runtime/actions'
const labels = {
  adopt: '把你的二创设定收入了原作',
  branch: '从作品接写',
  update: '发布了作品',
  collection: '更新了合集',
  like: '喜欢了你的作品',
  feature: '将你的作品选入世界精选',
  follow: '关注了你',
  reply: '回复了你',
  mention: '提到了你',
  comment: '留言了',
  review: '社区处理结果已更新',
}
const decisions = {
  open: '待处理',
  hide: '已隐藏',
  mute: '已隐藏并禁言',
  dismiss: '未发现违规',
  restore: '已恢复',
  upheld_hide: '维持隐藏',
  upheld_mute: '维持禁言',
}
const router = useRouter(),
  route = useRoute()
const names = computed(() => (me.value?.moderator ? ['动态', '申诉', '管理'] : ['动态', '申诉']))
const tab = ref(names.value.includes(route.query.tab) ? route.query.tab : '动态')
const review = ref(null),
  appeal = ref({}),
  busy = ref(false)
const date = (t) =>
  new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
async function reload() {
  try {
    busy.value = true
    await refresh()
    if (me.value?.moderator && tab.value === '管理') review.value = await api('/moderation')
  } catch (e) {
    notice(e.message)
  } finally {
    busy.value = false
  }
}
watch(tab, reload)
onMounted(() => {
  if (me.value) void reload()
})
async function open(message) {
  if (!message.read) await send('/messages', { id: message.id })
  if (message.kind === 'review') {
    tab.value = '申诉'
    return
  }
  if (!message.work) {
    router.push('/profile/' + message.actor)
    return
  }
  const url = readLink({ id: message.work }, message.chapter, message.version)
  if (message.chapter || message.comment) url.query.discuss = 1
  if (message.paragraph != null) url.query.p = message.paragraph
  if (message.comment) url.query.comment = message.comment
  router.push(url)
}
async function decide(id, decision) {
  if (busy.value) return
  busy.value = true
  await send('/review', { id, decision }, '已处理')
  await reload()
}
</script>
<template>
  <main v-if="me">
    <nav class="line-tabs section">
      <button v-for="label in names" :key="label" :aria-pressed="tab === label" @click="tab = label">
        {{ label }}
      </button>
      <span class="spacer"></span>
      <button aria-label="刷新" @click="reload" :disabled="busy"><InkIcon name="arrows-clockwise" /></button>
    </nav>
    <template v-if="tab === '动态'">
      <div v-if="!data.messages.length" class="empty">这里会收到回复、提及和关注的更新</div>
      <div v-else class="section row">
        <small>最近动态</small><button class="quiet" @click="send('/messages', {})"><InkIcon name="checks" />全部已读</button>
      </div>
      <button v-for="m in data.messages" :key="m.id" class="listing row" @click="open(m)">
        <div class="spacer">
          <div :class="{ unread: !m.read }">
            <strong>{{ m.name }}</strong
            >&emsp;{{ labels[m.kind] }}
          </div>
          <p>{{ m.title }}</p>
          <small v-if="m.snippet" class="snippet">“{{ m.snippet }}”</small>
          <small>{{ date(m.date) }}</small>
        </div>
        <InkIcon name="caret-right" />
      </button>
    </template>
    <template v-else-if="tab === '申诉'">
      <div v-if="!data.cases?.length" class="empty">暂无处理记录</div>
      <section v-for="item in data.cases" :key="item.id" class="section stack">
        <div class="row">
          <strong
            >{{ item.reported ? '我的举报' : '收到的处理' }} · {{ item.comment ? '评论' : '作品' }} ·
            {{ decisions[item.decision] }}</strong
          ><small>{{ date(item.date) }}</small>
        </div>
        <p>{{ item.reason }}</p>
        <form
          v-if="!item.reported && ['hide', 'mute'].includes(item.decision) && !item.appeal"
          @submit.prevent="send('/appeal', { id: item.id, reason: appeal[item.id] }, '申诉已送达')"
        >
          <textarea v-model.trim="appeal[item.id]" maxlength="500" required placeholder="说明情况"></textarea>
          <button class="link">提交申诉</button>
        </form>
        <small v-else-if="item.appeal"
          >{{ ['hide', 'mute'].includes(item.decision) ? '等待复核 · ' : '' }}{{ item.appeal }}</small
        >
      </section>
    </template>
    <template v-else-if="review && me.moderator">
      <section class="section stack">
        <h3>内测概览</h3>
        <p>
          注册 {{ review.metrics.readers }} 人 · 二创 {{ review.metrics.creations }} 篇 · 留言
          {{ review.metrics.discussions }} 条
        </p>
        <p>读到章末 {{ review.metrics.reads }} 次 · 间隔一天以上回访 {{ review.metrics.returning }} 人</p>
        <small v-if="review.metrics.samples"
          >自愿分享的 {{ review.metrics.samples }} 次阅读中，平均前台停留 {{ review.metrics.seconds }} 秒。共回翻
          {{ review.metrics.backtracks }} 次，打开段评 {{ review.metrics.opened }} 次。</small
        >
      </section>
      <div v-if="!review.tasks.length" class="empty">暂时没有待审核内容</div>
      <section class="section stack" v-for="item in review.tasks" :key="item.id">
        <router-link :to="'/read/' + item.work" class="link">{{ item.name }} · {{ item.title }} ›</router-link>
        <p v-if="item.body">{{ item.body }}</p>
        <p>举报&emsp;{{ item.reason }}</p>
        <p v-if="item.appeal">申诉&emsp;{{ item.appeal }}</p>
        <div class="row" v-if="item.appeal">
          <button @click="decide(item.id, 'restore')">恢复</button
          ><button @click="decide(item.id, 'uphold')">维持处理</button>
        </div>
        <div class="row" v-else>
          <button @click="decide(item.id, 'dismiss')">驳回</button
          ><button @click="decide(item.id, 'hide')">隐藏</button
          ><button class="danger" @click="decide(item.id, 'mute')">隐藏并禁言</button>
        </div>
      </section>
    </template>
  </main>
  <main v-else class="empty"><button class="subtle" @click="signedIn">登录查看消息</button></main>
</template>
<style scoped>
.unread:before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 100%;
  background: var(--accent);
  margin: 0 6px 2px 0;
}
.section.stack {
  border-bottom: 1px solid var(--hairline-soft);
}
.listing p {
  margin-block: 4px;
}
.listing svg,
.line-tabs svg {
  color: var(--text-muted);
  width: 17px;
}
</style>
