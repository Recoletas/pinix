import { computed, ref, shallowRef } from 'vue'
import { resolveApiOrigin } from '../../../platform/network/runtimeOrigin'
import { isNativePlatform } from '../../../platform/runtime'
import { isSampleArt } from '../../../../community/sampleArt.mjs'

export const empty = () => ({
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
export const me = computed(() => data.value.self)
export const myPreferences = computed(() => data.value.preferences || {})
export const unread = computed(() => data.value.messages.filter((m) => !m.read).length)
export const usb =
  import.meta.env.VITE_PINIX_USB === 'true' && isNativePlatform()
    ? { origin: 'http://127.0.0.1:5182', label: '连接本机开发服务 · USB' }
    : null
const saved = localStorage.getItem('pinix.origin')
export const server = ref(
  saved && (saved.startsWith('https://') || saved === usb?.origin) ? saved : resolveApiOrigin(),
)
export const storageName = (kind) => 'pinix.' + kind + ':' + (server.value || location.origin)
export const readingName = storageName('temporary')
export const sessionScope = () => storageName('position') + ':' + (me.value?.id || 'guest')
export const temporary = ref(sessionStorage.getItem(readingName) || '')
export const preview = computed(
  () => sessionStorage.getItem('pinix.offline') === '1' || (isNativePlatform() && !server.value),
)
export function selectOffline(value) {
  if (value) sessionStorage.setItem('pinix.offline', '1')
  else sessionStorage.removeItem('pinix.offline')
  location.hash = '/'
  location.reload()
}
export const card = (id) => data.value.feed.find((row) => row.id === id)
export const readLink = (item, chapter = '', version = '') => ({
  path: '/read/' + item.id + (chapter ? '/' + chapter : ''),
  query: version ? { v: version } : {},
})
export const imageUrl = (source) =>
  isSampleArt(source) || /^shelf-\d+\.(png|jpg)$/.test(source) || (preview.value && /^folio-[0-9a-f-]{36}\.webp$/.test(source))
    ? './' + source
    : server.value + '/api/community/files/' + source
export const following = (type, id) => data.value.follows.some((f) => f.type === type && f.id === id)
export const reacted = (type, id) => data.value.reactions.some((f) => f.type === type && f.id === id)
export const readingScope = () => (preview.value ? 'sample' : sessionScope())
