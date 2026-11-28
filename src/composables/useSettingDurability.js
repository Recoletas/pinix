import { flushNativeStorageMirror } from '../platform/storage/nativeStorageMirror.js'

export function createSettingDurabilityConfirmer(notify, tr) {
  let failureNotified = false
  return async function confirmSettingDurability(label) {
    const persisted = await flushNativeStorageMirror()
    if (persisted?.ok) {
      failureNotified = false
      return true
    }
    if (!failureNotified) {
      failureNotified = true
      notify(tr('{value0}已写入当前工作区，但设备持久化失败；请稍后重试或先导出备份', { value0: label }))
    }
    return false
  }
}
