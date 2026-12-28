import { communitySession } from '../../../platform/network/communitySession'
import { isNativePlatform } from '../../../platform/runtime'
import { applyTaste, recordTaste } from '../../../../community/readingTaste.mjs'
import { communityRequest } from '../../../services/community/request'
import { data, empty, me, usb, server, storageName, readingName, temporary, preview } from './scope'
import { newDraft, ui, notice, router } from './navigation'
import { applyReadingReset, removeBookmarks } from './bookmarks'

const session = communitySession(server.value)
const jackets = JSON.parse(document.getElementById('reading-jackets')?.textContent || '[]')
// A same-origin login changes the HttpOnly cookie in every tab. Invalidate an
// open private assistant immediately, without broadcasting an identity or text.
const accounts = session.browser ? new BroadcastChannel('pinix.account') : null
accounts?.addEventListener('message', () => {
  if (preview.value) return
  forgetAccount()
  ui.ready = false
  if (!router.currentRoute.value.path.startsWith('/writing')) void refresh()
})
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
export const sampleProgress = JSON.parse(localStorage.getItem('pinix.trial') || '{}')
// Explicit guest choices belong to this device, separate from reading progress and accounts.
const guestShelfKey = storageName(preview.value ? 'trialShelf' : 'shelf')
export function saveForGuest(id, active) {
  const reactions = data.value.reactions.filter(r => r.id !== id || r.type !== 'save')
  if (active) reactions.push({ type: 'save', id })
  localStorage.setItem(guestShelfKey, JSON.stringify(reactions.filter(r => r.type === 'save').map(r => r.id)))
  data.value = { ...data.value, reactions }
}
const guest = localStorage.getItem(storageName('guest')) || crypto.randomUUID()
localStorage.setItem(storageName('guest'), guest)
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
export async function api(path, body, signal, keepalive = false, onDelta) {
  if (preview.value) throw Error('样章可离线阅读。请先连接社区。')
  const token = await session.read()
  const account = me.value?.id
  try {
    return await communityRequest({
      origin: server.value, guest, browserId: session.browser && (account || 'guest'),
      temporary: temporary.value, token, path, body, signal, keepalive, onDelta,
    })
  } catch (error) {
    if (error.status === 401 && me.value?.id === account && token === (await session.read())) {
      if (token || account) {
        await clearSession(false)
        void refresh()
      }
      if (path !== '/home' && !onDevicePage()) ui.panel = 'account'
    }
    throw error
  }
}
function onDevicePage() {
  const { path } = router.currentRoute.value
  return path.startsWith('/writing') || path.startsWith('/local-read/') || path === '/shelf'
}
export const samples = () => import('./offlineEditions').then(m => m.offlineEditions())
let serial = 0
export async function refresh() {
  const request = ++serial
  try {
    const view = preview.value
      ? (await samples()).sampler(sampleProgress)
      : await api('/home')
    if (request !== serial) return
    if (!view.self && !temporary.value) {
      view.reactions = JSON.parse(localStorage.getItem(guestShelfKey) || '[]').map(id => ({ type: 'save', id }))
      const prefs = localTaste()
      view.preferences = { ...prefs, trail: applyTaste(view.feed, prefs) }
    }
    // Local classroom artwork is edition-specific. Never replace an author's
    // cover or treat an illustrated book jacket as a scene in the text.
    for (const jacket of jackets) {
      const book = view.feed.find(w => w.sample && w.source?.fullText && w.version === jacket.version &&
        w.title === jacket.title && w.author === jacket.author)
      if (book && !book.cover) book.cover = jacket.image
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
// Visitors keep only their current tab's choices. These are never uploaded at sign-in.
export function localTaste(change) {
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
