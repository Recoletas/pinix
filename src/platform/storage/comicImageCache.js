import { Directory, Filesystem } from '@capacitor/filesystem'
import { currentPlatform } from '../runtime.js'

// A disposable recovery copy, never a persistence receipt. Core still owns
// the asset, its references, the canonical binary store and rollback.
const folder = 'comic-recovery-v1'
const maxBytes = 64 * 1024 * 1024
const maxImage = 12 * 1024 * 1024
const directory = Directory.Cache

async function hash(data) {
  const bytes = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
}

async function location(asset) {
  const digest = asset?.generationParams?.comicImageSha256
  if (!asset?.projectId || !asset.id || !/^[a-f0-9]{64}$/.test(digest || '')) return null
  const key = await hash(new TextEncoder().encode(JSON.stringify([asset.projectId, asset.id, digest])))
  return { directory, path: folder + '/' + key }
}

async function trim(filesystem) {
  const { files } = await filesystem.readdir({ path: folder, directory })
  let size = 0
  for (const file of files.sort((a, b) => b.mtime - a.mtime)) {
    if (!/^[a-f0-9]{64}$/.test(file.name)) continue
    size += file.size
    if (size > maxBytes) await filesystem.deleteFile({ path: folder + '/' + file.name, directory })
  }
}

export function createComicImageCache({ filesystem = Filesystem, enabled = currentPlatform() === 'android' } = {}) {
  async function archive(save, libraryKey, entry, options) {
    const data = entry?.data
    if (!enabled || options?.purpose !== 'comic-panel' || !options.projectId || options.binaryStore || options.indexedDBImpl ||
        typeof data !== 'string' || data.length > maxImage * 4 / 3 + 64 || !/^data:image\/[\w.+-]+;base64,/i.test(data)) {
      return save(libraryKey, entry, options)
    }
    const payload = data.slice(data.indexOf(',') + 1).replace(/\s/g, '')
    if (!payload || payload.length > maxImage * 4 / 3) return save(libraryKey, entry, options)
    let digest
    try {
      digest = await hash(new TextEncoder().encode(payload))
    } catch { return save(libraryKey, entry, options) }
    const result = await save(libraryKey, {
      ...entry, generationParams: { ...entry.generationParams, comicImageSha256: digest }
    }, options)
    try {
      const file = await location({ ...result, id: result.mediaAssetId })
      if (file) {
        await filesystem.writeFile({ ...file, data: payload, recursive: true })
        await trim(filesystem)
      }
    } catch { /* A full or evicted cache must not repeat a successful generation. */ }
    return result
  }

  async function read(asset) {
    if (!enabled || asset?.purpose !== 'comic-panel') return null
    try {
      const file = await location(asset)
      if (!file) return null
      const { data } = await filesystem.readFile(file)
      if (typeof data !== 'string') return null
      const payload = data.replace(/\s/g, '')
      if (payload.length > maxImage * 4 / 3 || await hash(new TextEncoder().encode(payload)) !== asset.generationParams.comicImageSha256) return null
      const binary = atob(payload)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      return new Blob([bytes], { type: asset.mimeType })
    } catch { return null }
  }

  async function forget(asset) {
    if (!enabled || asset?.purpose !== 'comic-panel') return
    try {
      const file = await location(asset)
      if (file) await filesystem.deleteFile(file)
    } catch { /* The OS may have already evicted the entry. */ }
  }
  return { enabled, archive, read, forget }
}

export const comicImageCache = createComicImageCache()
