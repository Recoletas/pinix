import { flushNativeStorageMirror } from '../platform/storage/nativeStorageMirror.js'

export function settingDurabilityFailureMessage(label, tr) {
  return tr('{value0}已写入当前工作区，但设备持久化失败；请稍后重试或先导出备份', { value0: label })
}

export async function confirmSettingPersistence(label, tr) {
  const persisted = await flushNativeStorageMirror()
  if (persisted?.ok) return { ok: true }
  return { ok: false, message: settingDurabilityFailureMessage(label, tr) }
}

export function createSettingDurabilityConfirmer(notify, tr) {
  let failureNotified = false
  return async function confirmSettingDurability(label) {
    const result = await confirmSettingPersistence(label, tr)
    if (result.ok) {
      failureNotified = false
      return true
    }
    if (!failureNotified) {
      failureNotified = true
      notify(result.message)
    }
    return false
  }
}
