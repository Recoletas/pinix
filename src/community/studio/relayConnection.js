import { api } from '../shell/runtime/session'
import { me, preview, server, temporary } from '../shell/runtime/scope'
import { phoneRelay } from '../../services/writing/phoneRelay'

export function connectRelay(accountId, active = () => true) {
  const origin = server.value || location.origin
  return phoneRelay({
    api,
    origin,
    accountId,
    guard() {
      if (
        !active() ||
        accountId !== me.value?.id ||
        origin !== (server.value || location.origin) ||
        temporary.value ||
        preview.value
      )
        throw Error('账号或服务地址已切换，请重新打开。')
    },
  })
}

export async function clearPendingRelays(accountId) {
  await connectRelay(accountId).clearPending()
}
