<script setup>
import InkIcon from '../shell/ui/InkIcon.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { showConfirmDialog } from 'vant'
import { me, data, server, preview, selectOffline, usb, temporary } from '../shell/runtime/scope'
import { changeTaste, send, follow } from '../shell/runtime/actions'
import { ui, notice } from '../shell/runtime/navigation'
import { clearSession, connect, changeTemporary, api, refresh } from '../shell/runtime/session'
import { options, saveOptions } from '../shell/runtime/theme'
import { kinds, tagList } from '../../../community/content.mjs'
import { isNativePlatform } from '../../platform/runtime'
import StudyReport from '../reading/public/StudyReport.vue'
import Sheet from '../shell/ui/Sheet.vue'
import { study } from '../reading/public/readingStudy'
const AssistantModels = defineAsyncComponent(() => import('../studio/public/AssistantModels.vue'))
const modelSheet = ref(false)
const modelMenu = ref()
const router = useRouter()
const development = import.meta.env.DEV
const prefs = computed(() => data.value.preferences)
const signals = computed(() => (prefs.value.trail || []).map(({ version, choice }) => ({
  work: data.value.feed.find((w) => w.version === version), choice,
})))
const worlds = computed(() => data.value.feed.filter((w) => w.id === w.world))
const origin = ref(server.value)
const world = ref(''),
  worldTags = ref(''),
  tags = ref(''),
  kind = ref(''),
  style = ref(''),
  pov = ref(''),
  problem = ref('')
const labels = {
  entity:'关联',
  fandom: '同人圈',
  work: '作品',
  author: '作者',
  tag: '标签',
  world: '世界',
  character: '人物',
  list: '合集',
}
function reset() {
  const p = prefs.value
  tags.value = (p.reading?.tags || []).join('，')
  kind.value = p.reading?.kind || ''
  style.value = p.creating?.style || ''
  pov.value = p.creating?.pov || ''
  world.value = worlds.value[0]?.id || ''
}
watch(() => me.value?.id, reset, { immediate: true })
watch(
  world,
  (id) => {
    worldTags.value = (prefs.value.worlds?.[id] || []).join('，')
  },
  { immediate: true },
)
async function update(values) {
  return changeTaste(values, '已保存')
}
async function handle(event, key) {
  const changed = await update({ [key]: event.target.checked })
  if (!changed) event.target.checked = !!prefs.value[key]
}
async function logout() {
  try {
    await api('/logout', {})
    await clearSession()
    await refresh()
    router.replace('/')
  } catch (e) {
    notice(e.message)
  }
}
async function erase() {
  try {
    await showConfirmDialog({
      title: '清空阅读进度？',
      message: '会清除本账号的章节进度和停读位置，已解锁的档案与分支会重新隐藏。',
      confirmButtonText: '清空',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  if(await update({ eraseHistory: true }))study(false)
}
async function changeServer(address) {
  try {
    await connect(address)
  } catch (e) {
    problem.value = e.message
  }
}
function labelOf({ type, id }) {
  if(type==='entity') return data.value.feed.flatMap(w=>w.entities || []).find(e=>e.id===id)?.name || '尚未解锁'
  const [book, person] = id.split(':')
  if (type === 'character')
    return data.value.worlds[book]?.objects.find((o) => o.id === person)?.name || '未解锁人物'
  if (type === 'author') return data.value.people.find((p) => p.id === id)?.name || '读者'
  if (type === 'world') return worlds.value.find((w) => w.id === id)?.title || '未公开世界'
  if (type === 'list') return data.value.lists.find((l) => l.id === id)?.title || '合集'
  return id
}
</script>
<template>
  <main class="settings">
    <section class="section row">
      <div>
        <h1>{{ me?.name || (preview ? '离线试读' : '访客') }}</h1>
        <small v-if="!me">{{
          preview ? '可直接阅读示例。连接后参与讨论和创作。' : '登录后在不同设备继续阅读。'
        }}</small>
      </div>
      <button v-if="me" class="quiet" @click="logout">退出登录</button>
      <button v-else-if="!preview" class="action" @click="ui.panel = 'account'">登录</button>
    </section>
    <section class="section stack" @change="saveOptions">
      <h3><InkIcon name="book-open" /> 阅读</h3>
      <label class="row"
        >外观<select v-model="options.theme" class="simple">
          <option value="auto">跟随系统</option>
          <option value="dark">深色</option>
          <option value="light">浅色</option>
        </select></label
      >
      <label class="row">显示段末气泡<input type="checkbox" v-model="options.bubbles" /></label>
      <label class="row">纯文字，隐藏插图与地图<input type="checkbox" v-model="options.pure" /></label>
      <template v-if="me">
        <label class="row"
          >隐藏 AI 独立创作<input
            type="checkbox"
            :checked="prefs.hideGenerated"
            @change="handle($event, 'hideGenerated')"
        /></label>
        <form class="stack" @submit.prevent="update({ reading: { tags: tagList(tags), kind } })">
          <input v-model="tags" aria-label="阅读偏好" placeholder="常读标签，用逗号隔开" />
          <div class="row">
            <select v-model="kind" aria-label="偏好体裁" class="spacer">
              <option value="">不限体裁</option>
              <option v-for="(title, k) in kinds" :value="k" :key="k">{{ title }}</option>
            </select>
            <button class="subtle">保存阅读偏好</button>
          </div>
        </form>
      </template>
    </section>
    <section class="section">
      <button class="open-models" @click="modelSheet = true">
        <InkIcon name="chat-text" />助手模型<InkIcon name="caret-right" />
      </button>
      <Sheet :show="modelSheet" :title="modelMenu?.title || '助手模型'" :go-back="modelMenu?.back" @close="modelSheet = false">
        <template v-if="modelMenu?.back" #leading>
          <button aria-label="上一级" @click="modelMenu.back"><InkIcon name="caret-left" /></button>
        </template>
        <AssistantModels v-if="modelSheet" ref="modelMenu" @close="modelSheet = false" />
      </Sheet>
    </section>
    <template v-if="me">
      <details class="section">
        <summary><InkIcon name="pencil-line" /> 创作偏好</summary>
        <form class="stack" @submit.prevent="update({ creating: { style, pov } })">
          <label>常用视角<input v-model.trim="pov" maxlength="50" placeholder="例如第三人称限知" /></label>
          <label
            >私人文风说明<textarea
              v-model.trim="style"
              maxlength="500"
              placeholder="只用于你自己的试读稿"
            ></textarea>
          </label>
          <label class="row"
            >允许 Pinax 桌面端读取创作偏好<input
              type="checkbox"
              :checked="prefs.sync"
              @change="handle($event, 'sync')"
          /></label>
          <button class="subtle">保存创作偏好</button>
        </form>
      </details>
      <details v-if="worlds.length" class="section">
        <summary><InkIcon name="planet" /> 世界偏好</summary>
        <form
          class="stack"
          @submit.prevent="update({ worlds: { ...prefs.worlds, [world]: tagList(worldTags) } })"
        >
          <select v-model="world" aria-label="选择世界">
            <option v-for="w in worlds" :key="w.id" :value="w.id">{{ w.title }}</option>
          </select>
          <input v-model="worldTags" aria-label="世界标签" placeholder="只在这个世界想看的标签" />
          <button class="subtle">保存世界偏好</button>
        </form>
      </details>
    </template>
      <section id="taste" class="section stack">
        <h3><InkIcon name="shield-check" /> 推荐与隐私</h3>
        <label class="row"
          >暂停偏好学习<input type="checkbox" :checked="prefs.paused" @change="handle($event, 'paused')"
        /></label>
        <small>在正文停留至少 8 秒、经过中段并读到章末，才计入推荐。保留近 30 天的 24 部作品。<template v-if="!me">偏好仅在当前标签页有效。</template></small>
        <details v-if="signals.length">
          <summary>影响推荐的作品 · {{ signals.length }}</summary>
          <div class="row" v-for="{ work, choice } of signals" :key="work.version">
            <span><small>{{ { read: '读过', more: '多看', less: '少看' }[choice] }}</small>&emsp;{{ work.title }}</span>
            <button class="quiet" @click="update({ taste: { id: work.id, version: work.version, choice: 'undo' } })">撤销</button>
          </div>
        </details>
        <div v-if="me">
          <label class="row"
            >分享阅读体验数据<input
              type="checkbox"
              :checked="prefs.shareReading"
              @change="handle($event, 'shareReading')"
          /></label>
          <small
            >读到章末时，记录前台秒数、回翻和打开段评的次数，仅用于内测汇总。暂停学习或临时阅读时不采集。关闭会清除这些数据。</small
          >
        </div>
        <div v-if="!preview">
          <label class="row"
            >临时阅读<input
              :checked="!!temporary"
              type="checkbox"
              @change="changeTemporary($event.target.checked)"
          /></label>
          <small>单独记录本次进度，退出后恢复书架。点赞、发言和关注仍会保留。</small>
        </div>
        <details v-if="Object.keys(prefs.learned || {}).length">
          <summary>从喜欢和收藏中学到的标签</summary>
          <div v-for="(_, t) in prefs.learned" :key="t" class="row">
            {{ t }}<button :aria-label="'忘记' + t" @click="update({ forget: t })"><InkIcon name="x" /></button>
          </div>
        </details>
        <details v-if="data.blocks.length">
          <summary>已屏蔽 · {{ data.blocks.length }}</summary>
          <div class="row" v-for="b in data.blocks" :key="b.type + b.id">
            <span>{{ labels[b.type] }}&emsp;{{ b.label }}</span
            ><button
              class="link"
              @click="send('/block', { id: b.id, type: b.type, active: false }, '已恢复')"
            >
              恢复
            </button>
          </div>
        </details>
        <details v-if="data.follows.length">
          <summary>关注管理 · {{ data.follows.length }}</summary>
          <div class="row" v-for="f in data.follows" :key="f.type + f.id">
            <span>{{ labels[f.type] }}&emsp;{{ labelOf(f) }}</span>
            <button class="quiet" @click="follow(f.type, f.id)">取消关注</button>
          </div>
        </details>
        <div class="row">
          <button v-if="!temporary" class="quiet" @click="update({ clear: true })">清除学习记录</button
          ><button v-if="me" class="quiet" @click="erase">清空阅读进度</button>
        </div>
        <router-link class="row" to="/messages?tab=管理" v-if="me?.moderator"
          >社区审核<InkIcon name="caret-right"
        /></router-link>
      </section>
    <StudyReport />
    <details id="connection"
      class="section"
      v-if="isNativePlatform() || development || server || preview"
      :open="preview || !!ui.problem"
    >
      <summary>社区连接</summary>
      <button v-if="preview && !isNativePlatform()" class="subtle" @click="selectOffline(false)">
        返回在线社区
      </button>
      <button v-if="usb" class="link" @click="changeServer(usb.origin)">{{ usb.label }}</button>
      <form
        v-if="isNativePlatform() || development || server"
        class="stack"
        @submit.prevent="changeServer(origin)"
      >
        <input v-model.trim="origin" placeholder="https://…" type="url" required aria-label="社区地址" />
        <p v-if="problem" role="alert">{{ problem }}</p>
        <small>仅使用可信的社区地址。切换后需重新登录。</small>
        <button class="action">连接社区</button>
        <button v-if="isNativePlatform() && server" type="button" class="quiet" @click="changeServer('')">
          使用离线试读
        </button>
      </form>
    </details>
  </main>
</template>
<style scoped>
.open-models {
  width: 100%;
  gap: 10px;
  padding: 0;
}
.open-models svg {
  color: var(--text-secondary);
}
.open-models svg:last-child {
  margin-left: auto;
}
.settings > section,
.settings > details {
  border-bottom: 1px solid var(--hairline-soft);
}
.settings .row {
  min-height: 38px;
  color: var(--text-primary);
}
.settings h3 svg,
.settings summary svg {
  margin-right: 7px;
  color: var(--text-secondary);
}
.settings .stack {
  gap: 5px;
}
.settings summary {
  cursor: pointer;
  line-height: 38px;
}
.settings form.stack {
  margin: 12px 0;
  gap: 12px;
}
.settings .row button {
  flex: none;
}
</style>
