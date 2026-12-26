<script setup>
import InkIcon from '../../shell/ui/InkIcon.vue'
import { computed, ref, shallowRef, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { authorship, policyLabels, openingAvailable } from '../../../../community/content.mjs'
import { api, refresh } from '../../shell/runtime/session'
import { me, preview, server, temporary } from '../../shell/runtime/scope'
import { ui, back, notice } from '../../shell/runtime/navigation'
import {
  bookChoices,
  beginEdition,
  releasePreview,
  selectedChapters,
} from '../../../services/writing/chapterPublication'
import { imageKeys, useReleaseImages } from './useReleaseImages'
import PublicationOptions from '../submission/PublicationOptions.vue'
import ReleaseArchive from './ReleaseArchive.vue'
import ReleasePreview from './ReleasePreview.vue'

const route = useRoute(),
  router = useRouter()
const book = shallowRef(),
  prior = shallowRef(),
  form = ref(),
  proof = shallowRef(),
  done = ref()
const error = ref(''),
  busy = ref(false),
  search = ref(''),
  account = ref(''),
  list = ref([])
const origin = server.value || location.origin
const usesSketch = computed(
  () =>
    form.value &&
    choices.value.some(({ id, photo }) => photo.generated && imageKeys(form.value).includes(id)),
)
const { choices, urls, loadExisting, uploadImages, checkAssets, counts, resetUploads } = useReleaseImages(
  book,
  form,
  error,
)
const chapters = computed(() => form.value.chapters.filter((c) => c.selected))
const selectedObjects = computed(() => form.value.archive.filter((o) => o.selected))
const online = computed(() => !preview.value && !temporary.value)
let active = true
onBeforeUnmount(() => {
  active = false
})
onBeforeRouteLeave(() => !busy.value)
function top() {
  window.scrollTo({ top: 0, behavior: 'instant' })
}
function guard() {
  if (
    !active ||
    origin !== (server.value || location.origin) ||
    !online.value ||
    !account.value ||
    account.value !== me.value?.id
  )
    throw Error('账号或服务地址有变，请重新核对署名。')
}
async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function choose(id) {
  proof.value = null
  const edition = id ? await api('/own/' + id) : null
  if (edition) guard()
  prior.value = edition
  form.value = beginEdition(book.value, route.query.chapter, edition)
  if (edition) await loadExisting(edition)
  top()
}
async function open(keepSelection = false) {
  await run(async () => {
    book.value = await bookChoices(route.params.bookId)
    if (!form.value) await choose('')
    if (!online.value) return
    if (!me.value) await refresh()
    if (!me.value) return
    const profile = await api('/published')
    account.value = profile.id
    guard()
    const keys = new Set(book.value.chapters.map((c) => c.id))
    list.value = profile.worlds.filter((w) => w.chapterIds.some((id) => keys.has(id)))
    if (!keepSelection && list.value.length) await choose(list.value[0].id)
  })
}
onMounted(() => open())
watch(
  () => me.value?.id,
  (id) => {
    if (busy.value || done.value || id === account.value) return
    proof.value = null
    resetUploads()
    const keep = !!form.value && !prior.value && !account.value
    if (!keep) form.value = null
    account.value = ''
    list.value = []
    if (book.value) void open(keep)
  },
)
function signIn() {
  ui.authMode = 'login'
  ui.panel = 'account'
}
function inspect() {
  run(async () => {
    const selected = await selectedChapters(book.value, form.value.chapters)
    const snapshot = releasePreview(form.value, selected, prior.value)
    checkAssets(snapshot)
    if (snapshot.opening && !openingAvailable(snapshot)) {
      delete snapshot.opening
      form.value.opening = null
      notice('原来的开场已不可见，改为随阅读自动选择')
    }
    proof.value = { ...snapshot, publicationId: crypto.randomUUID() }
    top()
  })
}
function setOpening(opening) {
  if (busy.value) return
  form.value.opening = opening
  proof.value = { ...proof.value, opening, publicationId: crypto.randomUUID() }
}
function publish() {
  run(async () => {
    guard()
    const body = structuredClone(proof.value)
    await uploadImages(body, guard)
    guard()
    done.value = await api('/publish', body)
    await refresh()
    top()
  })
}
function previous() {
  if (proof.value && !done.value) {
    proof.value = null
    error.value = ''
    top()
  } else back('/writing')
}
</script>
<template>
  <main class="release">
    <header class="bar">
      <button :disabled="busy" :aria-label="proof && !done ? '返回修改' : '返回原稿'" @click="previous">
        <InkIcon name="caret-left" />
      </button>
      <strong>{{ done ? '发布成功' : proof ? '公开预览' : prior ? '修订发布' : '选章发布' }}</strong>
      <span class="spacer" />
      <small v-if="form && !done">{{ chapters.length }} / {{ form.chapters.length }} 章</small>
    </header>
    <section v-if="done" class="section stack">
      <InkIcon name="check" />
      <h1>{{ proof.title }}</h1>
      <p>已发布 {{ proof.chapters.length }} 章。继续修改本机原稿不会改变这个版本。</p>
      <button class="action" @click="previous">继续写作</button>
      <router-link :to="'/read/' + done.id + '?v=' + done.version" class="link">查看公开版</router-link>
    </section>
    <ReleasePreview
      v-else-if="proof"
      :edition="proof"
      :prior="prior"
      :urls="urls"
      :author="me?.name"
      @opening="setOpening"
      class="section"
    />
    <section v-else-if="form" class="section stack">
      <div v-if="list.length" class="switch">
        <button
          v-for="w in list"
          :key="w.id"
          :aria-pressed="prior?.id === w.id"
          :disabled="busy"
          @click="run(() => choose(w.id))"
        >
          修订《{{ w.title }}》
        </button>
        <button :aria-pressed="!prior" :disabled="busy" @click="run(() => choose(''))">另发新作</button>
      </div>
      <input class="title" v-model="form.title" aria-label="发布书名" maxlength="160" />
      <div>
        <h3>将公开的章节</h3>
        <small>只发布勾选的正文。速记、私人笔记和候选稿不会带入。</small>
        <input v-if="form.chapters.length > 8" type="search" placeholder="查找章节" v-model="search" />
        <div class="chapter-list">
          <label v-for="c in form.chapters.filter((c) => c.title.includes(search))" :key="c.id" class="row">
            <input v-model="c.selected" type="checkbox" :aria-label="c.title" />
            <span class="spacer">{{ c.title }}</span>
            <small>{{ (counts[c.source] ?? c.count).toLocaleString() }} 字</small>
          </label>
        </div>
      </div>
      <ReleaseArchive v-model="form" :chapters="chapters" :urls="urls" :choices="choices" />
      <PublicationOptions v-model="form" :chapters="chapters" :objects="selectedObjects">
        <details>
          <summary>摘录与标签</summary>
          <div class="stack">
            <textarea
              v-model="form.excerpt"
              aria-label="公开摘录"
              placeholder="留空时选取第一章开头"
              maxlength="600"
            />
            <input v-model="form.tags" aria-label="标签" placeholder="标签，用逗号分开" />
          </div>
        </details>
      </PublicationOptions>
      <section class="stack">
        <h3>署名与授权</h3>
        <small>{{ me?.name || '登录后显示署名' }}</small>
        <small v-if="usesSketch">已选图片含 AI 试画，请核对创作方式。</small>
        <div class="switch">
          <button
            v-for="(label, k) in authorship"
            :key="k"
            :aria-pressed="form.ai === k"
            @click="form.ai = k"
          >
            {{ label }}
          </button>
        </div>
        <input
          v-model.trim="form.credit"
          aria-label="素材署名"
          placeholder="素材署名与来源（可选）"
          maxlength="250"
        />
        <label class="row">已完结 <input type="checkbox" v-model="form.complete" /></label>
        <label class="row" v-for="(name, k) in policyLabels" :key="k"
          >{{ name }}<input type="checkbox" v-model="form.policy[k]"
        /></label>
      </section>
    </section>
    <footer class="section">
      <p v-if="error" role="alert">{{ error }}</p>
      <button v-if="!form" @click="open()" class="action" :disabled="busy">
        {{ busy ? '正在读取…' : '重新读取' }}
      </button>
      <template v-else-if="!done">
        <button v-if="!proof" :disabled="busy || !chapters.length" class="action" @click="inspect">
          预览公开版
        </button>
        <template v-else>
          <button v-if="!online" class="action" @click="router.push('/settings')">连接社区后发布</button>
          <button v-else-if="!me" class="action" @click="signIn">登录后发布</button>
          <button v-else-if="!account" class="action" @click="open(true)">重新核对账号</button>
          <button v-else class="action" @click="publish" :disabled="busy">
            {{ busy ? '正在发布…' : prior ? '确认发布新版' : '确认发布' }}
          </button>
        </template>
      </template>
    </footer>
  </main>
</template>
<style scoped>
.release {
  padding-bottom: calc(84px + var(--safe-bottom));
}
.release header {
  padding-right: var(--gutter);
}
.release footer {
  position: fixed;
  bottom: 0;
  width: 100%;
  max-width: var(--page);
  background: var(--surface-workbench);
  border-top: 1px solid var(--hairline-soft);
  padding-block: 10px calc(10px + var(--safe-bottom));
  z-index: 8;
}
.release input.title {
  font-size: 21px;
  font-weight: 630;
  background: none;
  border: none;
  border-bottom: 1px solid var(--hairline-soft);
  padding-inline: 0;
  border-radius: 0;
}
.chapter-list {
  max-height: 34dvh;
  overflow: auto;
  margin-top: 10px;
}
.release label.row {
  min-height: 46px;
}
.chapter-list label:not(:last-child) {
  border-bottom: 1px solid var(--hairline-soft);
}
.release [role='alert'] {
  color: var(--text-error, var(--accent));
  margin: 0 0 7px;
}
.release :deep(details > summary) {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  line-height: 1.45;
  cursor: pointer;
  list-style: none;
}
.release :deep(summary small) {
  margin-inline-start: auto;
  flex-shrink: 0;
}
.release :deep(summary::-webkit-details-marker) {
  display: none;
}
.release :deep(details:not(.choice) > summary)::after {
  content: '';
  flex: none;
  width: 7px;
  height: 7px;
  transform: rotate(-45deg);
  border: solid var(--text-secondary);
  border-width: 0 1.5px 1.5px 0;
  margin: 0 6px 0 3px;
}
.release :deep(summary:not(:has(small)):not(.choice summary))::after {
  margin-inline-start: auto;
}
.release :deep(details[open]:not(.choice) > summary)::after {
  transform: rotate(45deg);
}
.release footer .action {
  width: 100%;
}
.release .stack {
  gap: 10px;
}
.switch {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
  background: var(--bg-secondary);
  border-radius: 9px;
  padding: 3px;
}
.switch button {
  flex: 1;
  min-width: 5.5em;
  font-size: 14px;
  border-radius: 7px;
  color: var(--text-secondary);
  padding-inline: 6px;
}
.switch button[aria-pressed='true'] {
  background: var(--surface-workbench);
  box-shadow: 0 1px 3px #0001;
  color: var(--text-primary);
  font-weight: 600;
}
</style>
