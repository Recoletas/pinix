import { api, refresh, localTaste } from './session'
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
export const react = (type, id) =>
  send(
    '/react',
    { type, id, active: !reacted(type, id) },
    type === 'save' ? (reacted(type, id) ? '已取消收藏' : '已收藏') : '',
  )
