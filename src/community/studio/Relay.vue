<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { showConfirmDialog } from 'vant'
import RelayPanel from './relay/RelayPanel.vue'
import { me, preview, server, temporary } from '../shell/runtime/scope'
import { refresh } from '../shell/runtime/session'
import { ui } from '../shell/runtime/navigation'
import { phoneJournal } from '../../services/writing/phoneRelay'
import { closingRelay } from '../../../shared/privateRelay'
import { connectRelay } from './relayConnection'
import { library, keyFor } from '../../services/writing/privateLibrary'
import { locationFor } from './public/locations'

const route = useRoute(),
  router = useRouter()
const panel = ref(null),
  busy = ref(false),
  checking = ref(false),
  pending = shallowRef([]),
  issue = ref('')
const origin = server.value || location.origin
let mounted = true
const session = computed(() => {
  const accountId = me.value?.id
  if (!accountId || temporary.value || preview.value) return null
  return connectRelay(accountId, () => mounted)
})
function login() {
  ui.authMode = 'login'
  ui.panel = 'account'
}
async function connect() {
  if (checking.value || session.value || preview.value || temporary.value) return
  checking.value = true
  try {
    await refresh()
    if (!me.value) pending.value = (await phoneJournal().list()).filter((link) => link.origin === origin)
  } finally {
    checking.value = false
  }
}
watch(session, () => {
  issue.value = ''
  busy.value = false
})
async function stop(link) {
  try {
    await showConfirmDialog({
      title: '关闭接力',
      message: '本机立即停发。使用原账号联网后清除该书的云端私稿。',
      confirmButtonText: '关闭接力',
    })
  } catch {
    return
  }
  try {
    await phoneJournal().save(closingRelay(link))
    pending.value = (await phoneJournal().list()).filter((item) => item.origin === origin)
  } catch (e) {
    issue.value = e.message
  }
}
async function open(link) {
  try {
    const book = await library.read(keyFor('book', link.bookId))
    const row = await library.read(keyFor('chapter', book.value.chapterIds.at(-1), link.bookId))
    await router.replace(locationFor(row))
  } catch (e) {
    issue.value = e.message
  }
}
function back(event) {
  if (event?.defaultPrevented || ui.panel) return
  event?.preventDefault()
  if (busy.value) return
  if (panel.value?.hasDetail()) panel.value.back()
  else if (history.state.back?.startsWith('/writing')) router.back()
  else router.replace('/writing')
}
onBeforeRouteLeave(() => !busy.value)
onMounted(() => {
  window.addEventListener('pinax:mobile-back', back)
  window.addEventListener('online', connect)
  void connect()
})
onBeforeUnmount(() => {
  mounted = false
  window.removeEventListener('pinax:mobile-back', back)
  window.removeEventListener('online', connect)
})
</script>
<template>
  <main class="mobile-relay">
    <header class="bar">
      <button aria-label="返回写作" :disabled="busy" @click="back()"><InkIcon name="caret-left" /></button>
      <h1>电脑接力</h1>
    </header>
    <p v-if="issue" role="alert">{{ issue }}</p>
    <RelayPanel
      v-if="session"
      :key="me.id"
      ref="panel"
      :session="session"
      phone
      :account="me.name"
      :book-id="route.query.book"
      @busy="busy = $event"
      @open="open"
    />
    <p v-else-if="checking" class="muted">正在连接…</p>
    <div v-else class="connect">
      <p>在电脑和手机登录同一账号，就能接着写。只有亲自选择的章节会发送。</p>
      <button v-if="preview || temporary" class="action" @click="router.push('/settings')">
        连接账号与服务
      </button>
      <template v-else>
        <button v-if="!ui.problem" class="action" @click="login">登录 Pinix</button>
        <button v-else class="action" @click="connect">重新连接</button>
        <div v-for="link in pending" :key="link.id" class="row">
          <span>{{ link.name }}</span>
          <small v-if="link.closing">已停发 · 待联网清除</small>
          <button v-else class="quiet" @click="stop(link)">关闭接力</button>
        </div>
      </template>
    </div>
  </main>
</template>
<style scoped>
.mobile-relay {
  --relay-touch: 44px;
  padding: 0 var(--gutter) calc(20px + var(--safe-bottom));
  min-height: 90dvh;
}
.mobile-relay .bar {
  padding-inline: 0;
  justify-content: flex-start;
  gap: 6px;
  margin-left: -10px;
}
.mobile-relay .bar h1 {
  font-size: 19px;
}
.mobile-relay :deep(.relay-bottom .go) {
  width: 100%;
}
.mobile-relay:has(.relay-bottom) {
  padding-bottom: 0;
}
.mobile-relay :deep(.relay:has(.relay-bottom)) {
  height: calc(100dvh - var(--bar-height) - var(--safe-bottom));
}
.connect {
  padding-top: 18vh;
  display: grid;
  gap: 20px;
}
.connect p {
  font: 18px/1.9 var(--font-body);
}
.connect .row {
  justify-content: space-between;
}
</style>
