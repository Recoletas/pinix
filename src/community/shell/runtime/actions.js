import { api, refresh, localTaste, saveForGuest } from './session'
import { me, following, reacted, preview } from './scope'
import { notice, ui, newDraft, router } from './navigation'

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
export async function changeTaste(change, message) {
  if (me.value) return send('/preferences', change, message)
  localTaste(change)
  await refresh()
  if (message) notice(message)
  return true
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
export function react(type, id) {
  const active = !reacted(type, id)
  const message = type === 'save' ? (active ? '已加入书架' : '已移出书架') : ''
  if (type !== 'save' || me.value) return send('/react', { type, id, active }, message)
  try {
    saveForGuest(id, active)
    notice(message)
  } catch {
    notice('无法保存到本机书架，请检查浏览器存储空间')
  }
}
