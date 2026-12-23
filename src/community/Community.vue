<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Popup, Loading } from 'vant'
import {
  BookOpen,
  LibraryBig,
  Compass,
  Search,
  Bell,
  Settings,
  ChevronLeft,
  X,
  SquarePen,
  CircleUserRound,
} from 'lucide-vue-next'
import {
  ui,
  data,
  me,
  refresh,
  api,
  setSession,
  notice,
  unread,
  back,
  preview,
  selectOffline,
  write,
  signedIn,
} from './state'
import ItemMenu from './ItemMenu.vue'
import { channels, channelOf } from './readingChannels'
const route = useRoute(),
  router = useRouter()
const tabs = [
  ['/', '阅读', BookOpen],
  ['/worlds', '探索', Compass],
  ['/writing', '写作', SquarePen],
  ['/shelf', '书架', LibraryBig],
]
const titles = { '/settings': '偏好与账号', '/search': '搜索', '/messages': '消息', '/write': '创作' }
const top = computed(() => tabs.find(([path]) => route.path === path))
const local = computed(() => route.path === '/writing' || route.path.startsWith('/writing/') || route.path.startsWith('/local-read/'))
const needsCommunity = computed(() => !local.value && route.path !== '/shelf')
const standalone = computed(() => local.value || ['/read/', '/world/'].some((p) => route.path.startsWith(p)))
const account = ref({ name: '', email: '', password: '', invite: '' })
const error = ref(''),
  busy = ref(false)
let focus
watch(
  () => ui.panel,
  (panel, old) => {
    if (panel && !old) focus = document.activeElement
    if (panel === 'account') focus?.blur?.()
    if (!panel && old) {
      ui.pendingWrite = null
      account.value.invite = ''
      error.value = ''
      account.value.password = ''
      nextTick(() => focus?.focus?.({ preventScroll: true }))
    }
  },
)
watch(
  () => route.fullPath,
  () => {
    ui.panel = ''
    ui.selected = null
  },
)
function androidBack(e) {
  const dialog = document.activeElement?.closest('.van-dialog')
  if (!dialog && !ui.panel) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (dialog) dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  else ui.panel = ''
}
function esc(e) {
  if (e.key === 'Escape' && ui.panel) ui.panel = ''
}
// A close requested offline must also finish if the writer goes back to
// reading. Only a signed-in session can delete its own pending transfers.
async function clearPendingRelays() {
  if (!me.value || preview.value || route.path === '/writing/relay') return
  const accountId = me.value.id
  try {
    const { clearPendingRelays: clear } = await import('./writing/relayConnection')
    await clear(accountId)
  } catch (e) {
    notice('电脑接力清除未完成，可在写作选项中重试。' + e.message)
  }
}
watch(() => me.value?.id, clearPendingRelays)
watch(
  () => route.matched.length > 0 && !local.value,
  (active) => {
    if (active && !ui.ready) void refresh()
  },
  { immediate: true },
)
onMounted(() => {
  window.addEventListener('pinax:mobile-back', androidBack, true)
  window.addEventListener('keydown', esc)
  window.addEventListener('online', clearPendingRelays)
})
onBeforeUnmount(() => {
  window.removeEventListener('pinax:mobile-back', androidBack, true)
  window.removeEventListener('keydown', esc)
  window.removeEventListener('online', clearPendingRelays)
})
async function authenticate() {
  busy.value = true
  error.value = ''
  const mode = ui.authMode
  try {
    const result = await api('/' + mode, account.value)
    await setSession(result.token)
    await refresh()
    const resume = ui.pendingWrite
    ui.panel = ''
    if (resume && me.value) write(resume)
    notice(mode === 'join' ? '已创建账号' : '已登录')
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
function messages() {
  if (signedIn()) router.push('/messages')
}
</script>
<template>
  <div class="pinix" :class="{ 'has-tabs': top }">
    <header v-if="!standalone" class="bar mainbar">
      <template v-if="top">
        <nav v-if="channels[route.path]" :aria-label="top[1]" class="channels">
          <button
            v-for="(label, i) of channels[route.path]"
            :key="label"
            :aria-pressed="channelOf(route) === label"
            @click="router.replace({ path: route.path, query: i ? { tab: label } : {} })"
          >
            {{ label }}
          </button>
        </nav>
        <router-link v-else to="/" class="brand"
          ><img src="/pinax-icon-192.png" width="25" height="25" alt="" />Pinix</router-link
        >
        <div class="spacer"></div>
        <button v-if="preview" class="quiet" @click="router.push('/settings')">离线试读</button>
        <button aria-label="搜索" @click="router.push('/search')"><Search /></button>
        <button v-if="!preview" aria-label="消息" class="bell" @click="messages">
          <Bell /><i v-if="unread" />
        </button>
        <button v-if="route.path === '/shelf'" aria-label="设置" @click="router.push('/settings')">
          <Settings />
        </button>
        <button v-else-if="!preview" aria-label="偏好与账号" @click="router.push('/settings')">
          <CircleUserRound />
        </button>
      </template>
      <template v-else>
        <button aria-label="返回" @click="back()"><ChevronLeft /></button>
        <strong>{{ route.name === 'fandom' ? '同人圈' : titles[route.path] || '个人主页' }}</strong>
        <div class="spacer"></div>
        <button v-if="route.name === 'fandom'" aria-label="搜索同人圈" @click="router.push('/search')">
          <Search />
        </button>
        <button v-if="me && route.path.startsWith('/profile/')" @click="router.push('/settings')">
          <Settings />
        </button>
      </template>
    </header>
    <div v-if="needsCommunity && !ui.ready" class="empty"><Loading /></div>
    <section
      v-else-if="
        needsCommunity && ui.problem && !data.feed.length && route.path !== '/settings' && route.path !== '/write'
      "
      class="empty"
    >
      <p>社区连接暂时不可用</p>
      <small>{{ ui.problem }}</small>
      <button class="action" @click="refresh">重试</button>
      <router-link to="/settings">连接设置</router-link>
      <button v-if="!preview" class="quiet" @click="selectOffline(true)">离线试读</button>
    </section>
    <router-view v-else v-slot="{ Component }">
      <component :is="Component" :key="route.path + String(route.query.v || '')" />
    </router-view>
    <button v-if="needsCommunity && ui.problem && data.feed.length" class="connection-warning" @click="refresh">
      连接中断，点此重新连接
    </button>
    <nav v-if="top" class="dock" aria-label="主导航">
      <router-link v-for="[path, label, icon] in tabs" :key="path" :to="path"
        ><component :is="icon" />{{ label }}</router-link
      >
    </nav>
    <Popup
      :show="Boolean(ui.panel)"
      position="bottom"
      round
      safe-area-inset-bottom
      @click-overlay="ui.panel = ''"
      @update:show="
        (v) => {
          if (!v) ui.panel = ''
        }
      "
    >
      <form v-if="ui.panel === 'account'" class="sheet stack" @submit.prevent="authenticate">
        <header>
          <h2>{{ ui.authMode === 'join' ? '创建账号' : '登录 Pinix' }}</h2>
          <button type="button" aria-label="关闭" @click="ui.panel = ''"><X /></button>
        </header>
        <input
          v-if="ui.authMode === 'join'"
          v-model.trim="account.name"
          placeholder="公开昵称"
          maxlength="30"
          autocomplete="nickname"
          required
        />
        <input v-model.trim="account.email" placeholder="邮箱" type="email" autocomplete="email" required />
        <input
          v-if="ui.authMode === 'join' && data.inviteRequired"
          v-model="account.invite"
          placeholder="内测邀请码"
          required
        />
        <input
          v-model="account.password"
          type="password"
          minlength="8"
          maxlength="120"
          placeholder="密码，至少 8 位"
          :autocomplete="ui.authMode === 'join' ? 'new-password' : 'current-password'"
          required
        />
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="action" :disabled="busy">{{ ui.authMode === 'join' ? '注册并登录' : '登录' }}</button>
        <button
          type="button"
          class="quiet"
          @click="
            () => {
              ui.authMode = ui.authMode === 'join' ? 'login' : 'join'
              error = ''
            }
          "
        >
          {{ ui.authMode === 'join' ? '已有账号，去登录' : '创建新账号' }}
        </button>
      </form>
      <ItemMenu v-if="ui.panel === 'item' && ui.selected" :item="ui.selected" />
    </Popup>
  </div>
</template>
