import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { showToast } from 'vant'
import { resolveApiOrigin } from '../platform/network/runtimeOrigin'
import { communitySession } from '../platform/network/communitySession'
import { isNativePlatform } from '../platform/runtime'
import { isSampleArt } from '../../community/sampleArt.mjs'
import { applyTaste, recordTaste } from '../../community/readingTaste.mjs'
import { readKey } from '../../community/content.mjs'
import { readCompletionStream } from '../../shared/pinaxCompletionStream'

const empty = () => ({
  feed: [],
  worlds: {},
  follows: [],
  reactions: [],
  blocks: [],
  messages: [],
  lists: [],
  preferences: {},
  progress: {},
  positions: {},
  self: null,
})
export const data = shallowRef(empty())
export const ui = reactive({
  ready: false,
  problem: '',
  selected: null,
  panel: '',
  pendingWrite: null,
  authMode: 'login',
})
export const me = computed(() => data.value.self)
export const myPreferences = computed(() => data.value.preferences || {})
export const unread = computed(() => data.value.messages.filter((m) => !m.read).length)
export const options = reactive({
  theme: 'auto',
  face: 'serif',
  font: 18,
  leading: 1.85,
  bubbles: true,
  pure: false,
  ...JSON.parse(localStorage.getItem('pinix.reading') || '{}'),
})
export const usb =
  import.meta.env.VITE_PINIX_USB === 'true' && isNativePlatform()
    ? { origin: 'http://127.0.0.1:5182', label: '连接本机开发服务 · USB' }
    : null
const saved = localStorage.getItem('pinix.origin')
export const server = ref(
  saved && (saved.startsWith('https://') || saved === usb?.origin) ? saved : resolveApiOrigin(),
)
const storageName = (kind) => 'pinix.' + kind + ':' + (server.value || location.origin)
const session = communitySession(server.value)
// A same-origin login changes the HttpOnly cookie in every tab. Invalidate an
// open private assistant immediately, without broadcasting an identity or text.
const accounts = session.browser ? new BroadcastChannel('pinix.account') : null
accounts?.addEventListener('message', () => {
  if (preview.value) return
  forgetAccount()
  ui.ready = false
  if (!router.currentRoute.value.path.startsWith('/writing')) void refresh()
})
const readingName = storageName('temporary')
export const sessionScope = () => storageName('position') + ':' + (me.value?.id || 'guest')
export const temporary = ref(sessionStorage.getItem(readingName) || '')
export async function setSession(token) {
  await session.save(token)
  accounts?.postMessage(null)
  sessionStorage.removeItem(storageName('taste'))
  if (!temporary.value) removeBookmarks(storageName('position') + ':guest')
}
export async function clearSession(announce = true) {
  await session.save('')
  if (announce) accounts?.postMessage(null)
  forgetAccount()
}
function forgetAccount() {
  sessionStorage.removeItem(readingName)
  sessionStorage.removeItem(storageName('taste'))
  temporary.value = ''
  data.value = empty()
  ui.panel = ''
  ui.selected = null
  newDraft.value = null
  ui.pendingWrite = null
  serial++
}
export async function changeTemporary(enabled) {
  if (temporary.value && !enabled && !preview.value) {
    try {
      await api('/temporary/end', {})
    } catch (e) {
      notice(e.message)
      return
    }
  }
  const id = enabled ? crypto.randomUUID() : ''
  if (id) sessionStorage.setItem(readingName, id)
  else sessionStorage.removeItem(readingName)
  temporary.value = id
  data.value = { ...empty(), self: me.value }
  ui.ready = false
  await refresh()
}
export const preview = computed(
  () => sessionStorage.getItem('pinix.offline') === '1' || (isNativePlatform() && !server.value),
)
export function selectOffline(value) {
  if (value) sessionStorage.setItem('pinix.offline', '1')
  else sessionStorage.removeItem('pinix.offline')
  location.hash = '/'
  location.reload()
}
const sampleProgress = JSON.parse(localStorage.getItem('pinix.trial') || '{}')
const guest = localStorage.getItem(storageName('guest')) || crypto.randomUUID()
localStorage.setItem(storageName('guest'), guest)
let router
export function bindRouter(r) {
  router = r
}
export function back(fallback = '/') {
  if (history.state?.back) router.back()
  else router.replace(fallback)
}
export function notice(message) {
  showToast({ message, position: 'bottom', duration: 2200 })
}
export function saveOptions() {
  localStorage.setItem('pinix.reading', JSON.stringify(options))
}
// A shelf sort or type adjustment must not reset the current viewing theme.
watch(() => options.theme, () => applyTheme())
const dark = window.matchMedia('(prefers-color-scheme: dark)')
export function applyTheme(theme = options.theme) {
  const on = theme === 'dark' || (theme === 'auto' && dark.matches)
  const root = document.documentElement
  root.classList.toggle('theme-dark', on)
  root.classList.toggle('theme-light', !on)
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root)
    .getPropertyValue('--bg-secondary')
    .trim()
}
dark.addEventListener('change', () => applyTheme())
export const card = (id) => data.value.feed.find((row) => row.id === id)
export const readLink = (item, chapter = '', version = '') => ({
  path: '/read/' + item.id + (chapter ? '/' + chapter : ''),
  query: version ? { v: version } : {},
})
export const imageUrl = (source) =>
  isSampleArt(source) ? './' + source : server.value + '/api/community/files/' + source
export const following = (type, id) => data.value.follows.some((f) => f.type === type && f.id === id)
export const reacted = (type, id) => data.value.reactions.some((f) => f.type === type && f.id === id)
export const readingScope = () => (preview.value ? 'sample' : sessionScope())
const localPosKey = (workId) => 'pinix.workpos:' + readingScope() + ':' + workId

function removeBookmarks(scope) {
  const prefixes = ['pinix.workpos:' + scope + ':', 'pinix.bookmark.' + scope + ':', 'pinix.topics:' + scope + ':']
  for (const key of Object.keys(localStorage)) {
    if (prefixes.some((p) => key.startsWith(p))) localStorage.removeItem(key)
  }
}
function applyReadingReset(view) {
  const reset = view.preferences?.readingReset
  if (!reset || !view.self) return
  const scope = storageName('position') + ':' + view.self.id
  const key = 'pinix.cleared:' + scope
  if (localStorage.getItem(key) === String(reset)) return
  removeBookmarks(scope)
  localStorage.setItem(key, String(reset))
}
export function readLocalPosition(workId) {
  if (temporary.value) return null
  try {
    return JSON.parse(localStorage.getItem(localPosKey(workId)) || 'null')
  } catch {
    return null
  }
}
export function latestPosition(row) {
  if (!row?.chapters?.length) return null
  const valid = (p) => p?.version === row.version && row.chapters.some((c) => c.id === p.chapter)
  const serverPos = valid(data.value.positions?.[row.id]) ? data.value.positions[row.id] : null
  const local = readLocalPosition(row.id)
  const localPos = valid(local) ? local : null
  if (serverPos && localPos) return localPos.time >= serverPos.time ? localPos : serverPos
  return localPos || serverPos
}
export function fromProgress(row) {
  const recent = (c) => Number(data.value.progress[readKey(row, c.id)]) || 0
  const bestCompleted = row.chapters.reduce((best, c) => (recent(c) > recent(best) ? c : best))
  const completedTime = recent(bestCompleted)
  const pos = latestPosition(row)
  if (pos && pos.time >= completedTime) return pos.chapter
  return bestCompleted.id
}
export function reportPosition(
  row,
  { paragraph = null, placement = null, ratio = null, snippet = '' } = {},
  keepalive = false,
) {
  if (!row?.id || !row?.chapter) return
  const now = Date.now()
  const entry = {
    version: row.version,
    chapter: row.chapter,
    paragraph,
    placement,
    ratio,
    snippet,
    time: now,
  }
  if (!temporary.value) {
    try {
      localStorage.setItem(localPosKey(row.id), JSON.stringify(entry))
    } catch {
      // ignore storage errors
    }
  }
  data.value = {
    ...data.value,
    positions: { ...(data.value.positions || {}), [row.id]: entry },
  }
  if (preview.value) return
  void api(
    '/position',
    { id: row.id, version: row.version, chapter: row.chapter, paragraph, placement, ratio },
    undefined,
    keepalive,
  ).catch((error) => {
    if (!keepalive && error.status !== 401) notice('阅读位置未同步，' + error.message)
  })
}
export const newDraft = shallowRef(null)
export function write(seed = {}) {
  if (!signedIn()) {
    if (ui.panel === 'account') ui.pendingWrite = seed
    return
  }
  newDraft.value = seed
  router.push({ path: '/write', query: { draft: seed.draft?.id, edit: seed.edit } })
}
export function signedIn() {
  if (me.value) return true
  if (preview.value) {
    notice('连接社区后即可参与')
    router.push({ path: '/settings', hash: '#connection' })
    return false
  }
  ui.panel = 'account'
  return false
}
export function menu(item, panel = 'item') {
  ui.selected = item
  ui.panel = panel
}
export async function connect(origin) {
  if (!origin && isNativePlatform()) {
    await clearSession()
    localStorage.removeItem('pinix.origin')
    sessionStorage.removeItem('pinix.offline')
    return location.reload()
  }
  const parsed = new URL(origin)
  const loopback = parsed.origin === usb?.origin
  if (
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash ||
    (parsed.protocol !== 'https:' && !loopback)
  )
    throw Error('请填写社区的 HTTPS 根地址。')
  if (me.value && session.browser) await api('/logout', {})
  await clearSession()
  sessionStorage.removeItem('pinix.offline')
  localStorage.setItem('pinix.origin', parsed.origin)
  location.reload()
}
// Keep native picker access local to the selection. Upload and preview the same bytes.
export async function pickedImage(file) {
  if (!isNativePlatform()) return file
  try {
    return new Blob([await file.arrayBuffer()], { type: file.type })
  } catch (cause) {
    throw Error('无法读取相册里的这张图，请重新选择。', { cause })
  }
}
export async function api(path, body, signal, keepalive = false, onDelta) {
  if (preview.value) throw Error('样章可离线阅读。请先连接社区。')
  const token = await session.read()
  const headers = { 'X-Pinix-Guest': guest }
  if (onDelta) headers.Accept = 'text/event-stream'
  if (session.browser) headers['X-Pinix-Browser'] = me.value?.id || 'guest'
  if (temporary.value) headers['X-Pinix-Temporary'] = temporary.value
  if (token) headers.Authorization = 'Bearer ' + token
  const init = {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    signal: signal || (keepalive ? undefined : AbortSignal.timeout(30000)),
    keepalive,
    credentials: session.browser ? 'same-origin' : 'omit',
    redirect: 'error',
    cache: 'no-store',
  }
  if (body !== undefined) {
    if (body instanceof Blob) {
      init.body = body
      headers['Content-Type'] = body.type
    } else {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
  }
  const result = await fetch(server.value + '/api/community' + path, init).catch((cause) => {
    if (cause.name !== 'TypeError') throw cause
    throw Error('无法连接社区，请检查网络后重试。', { cause })
  })
  if (result.ok && onDelta && result.headers.get('content-type')?.includes('text/event-stream')) {
    const { content, ...receipt } = await readCompletionStream(result.body, onDelta)
    return { ...receipt, text: content.trim() }
  }
  if (result.ok && path.startsWith('/private/') && result.headers.get('content-type') === 'application/octet-stream')
    return result.blob()
  if (!result.headers.get('content-type')?.includes('application/json'))
    throw Error('未连接到 Pinix 社区服务。')
  const value = await result.json()
  if (!result.ok) {
    if (result.status === 401 && token === (await session.read())) {
      if (token || me.value) {
        await clearSession(false)
        void refresh()
      }
      if (path !== '/home' && !router.currentRoute.value.path.startsWith('/writing') && !router.currentRoute.value.path.startsWith('/local-read/')) ui.panel = 'account'
    }
    throw Object.assign(Error(value.error || '请求未完成'), { status: result.status })
  }
  return value
}
function onDevicePage() {
  const { path } = router.currentRoute.value
  return path.startsWith('/writing') || path.startsWith('/local-read/') || path === '/shelf'
}
const samples = () => import('./offlineEditions').then(m => m.offlineEditions())
let serial = 0
export async function refresh() {
  const request = ++serial
  try {
    const view = preview.value
      ? (await samples()).sampler(sampleProgress)
      : await api('/home')
    if (request !== serial) return
    if (!view.self && !temporary.value) {
      const prefs = localTaste()
      view.preferences = { ...prefs, trail: applyTaste(view.feed, prefs) }
    }
    applyReadingReset(view)
    data.value = view
    ui.problem = ''
  } catch (e) {
    if (request !== serial) return
    ui.problem = e.message
    if (ui.ready && !onDevicePage()) notice(e.message)
  } finally {
    if (request === serial) ui.ready = true
  }
}
export async function readArchive(work, chapter, signal) {
  if (preview.value) {
    const { sampleArchive } = await samples()
    return sampleArchive(sampleProgress, work.id, work.version, chapter)
  }
  const query = new URLSearchParams({ version: work.version, chapter, include: 'works' })
  return api('/archive/' + encodeURIComponent(work.id) + '?' + query, undefined, signal)
}
export async function readChapter(id, chapter, version, signal) {
  if (preview.value) return (await samples()).sampler(sampleProgress, id, chapter)
  const params = new URLSearchParams({ chapter: chapter || '', version: version || '' })
  return api('/read/' + encodeURIComponent(id) + '?' + params, undefined, signal)
}
// Visitors keep only their current tab's choices. These are never uploaded at sign-in.
function localTaste(change) {
  const name = storageName(preview.value ? 'trialTaste' : 'taste')
  const prefs = JSON.parse(sessionStorage.getItem(name) || '{}')
  if (!change) return prefs
  if (change.clear) prefs.trail = []
  if (change.paused != null) prefs.paused = change.paused
  if (change.taste) {
    const { version, choice } = change.taste
    prefs.trail = recordTaste(prefs.trail, version, choice)
  }
  sessionStorage.setItem(name, JSON.stringify(prefs))
}
export async function changeTaste(change, message) {
  if (me.value) return send('/preferences', change, message)
  localTaste(change)
  await refresh()
  if (message) notice(message)
  return true
}
export async function finish(row, sample) {
  if (!row) return
  if (preview.value) {
    sampleProgress[readKey(row, row.chapter)] = Date.now()
    localStorage.setItem('pinix.trial', JSON.stringify(sampleProgress))
  } else await api('/progress', { id: row.id, version: row.version, chapter: row.chapter, sample })
  await refresh()
}
export async function send(path, body, message) {
  if (!signedIn()) return
  try {
    const result = await api(path, body)
    await refresh()
    if (message) notice(message)
    return result
  } catch (e) {
    notice(e.message)
  }
}
export const follow = (type, id) => send('/follow', { type, id, active: !following(type, id) })
export const react = (type, id) =>
  send(
    '/react',
    { type, id, active: !reacted(type, id) },
    type === 'save' ? (reacted(type, id) ? '已取消收藏' : '已收藏') : '',
  )
