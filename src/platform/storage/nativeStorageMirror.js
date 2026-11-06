import { createStorageSnapshotMirror } from '@pinax/core/adapters/storageSnapshotMirror'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { isNativePlatform } from '../runtime.js'

const SNAPSHOT_FILES = Object.freeze(['pinax-state-a.json', 'pinax-state-b.json'])
const EXCLUDED_KEYS = new Set([
  'apiSettings',
  'text_model_configs',
  'image_model_configs',
  'video_model_configs',
  'mem0_settings',
  'worldbook_research_settings_v1',
  'media_assets_v1',
  'comic_pages_v1',
  'prose_image_library',
  'poetry_image_library_v1'
])
let activeMirror = null

export function createNativeStorageMirror({ filesystem = Filesystem, storage = globalThis.localStorage, native = isNativePlatform() } = {}) {
  return createStorageSnapshotMirror({
    storage, native, snapshotFiles: SNAPSHOT_FILES, excludedKeys: EXCLUDED_KEYS,
    readSnapshotFile: async path => (await filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })).data,
    writeSnapshotFile: (path, data) => filesystem.writeFile({ path, directory: Directory.Data, encoding: Encoding.UTF8, data, recursive: true })
  })
}

export function installNativeStorageMirror(options = {}) {
  activeMirror = createNativeStorageMirror(options)
  return activeMirror
}

export function scheduleNativeStorageMirror() {
  activeMirror?.schedule()
}

export async function flushNativeStorageMirror() {
  if (!activeMirror) return isNativePlatform()
    ? { ok: false, code: 'NATIVE_STORAGE_NOT_READY', reason: 'not-installed' }
    : { ok: true, skipped: true, reason: 'web-storage' }
  return activeMirror.flush()
}
