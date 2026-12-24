import { comicImageCache } from '../../platform/storage/comicImageCache'
import { STORAGE_KEYS } from '../../composables/useStorage'
import { normalizeImagePresentation, normalizeSourceRefs } from './narrativeAssets'
import { createMediaAssetModule } from '@pinax/core/media/mediaAssetStore'
import { createIndexedDbBinaryStore, normalizeBinary, blobToDataUrl, readImageBinaryDimensions } from './browserMediaBinaryStore'

export { createIndexedDbBinaryStore } from './browserMediaBinaryStore'
export const { MEDIA_ASSET_SCHEMA_VERSION, MEDIA_DATABASE_NAME, MEDIA_BINARY_STORE_NAME, createMediaAsset, saveExternalMediaAsset, listMediaAssets, saveMediaAsset, getMediaAsset, getMediaAssetDataUrl, updateMediaAsset, deleteMediaAsset, addGeneratedImageToLibrary, removeGeneratedImageFromLibrary, loadGeneratedImageLibrary, saveGeneratedImageLibraryRefs, listMediaBinaryIds, getMediaBinaryById, putMediaBinaryById, deleteMediaBinaryById, markMediaAssetAccepted } = createMediaAssetModule({
  storageKeys: STORAGE_KEYS, normalizeImagePresentation, normalizeSourceRefs,
  getStorage: () => globalThis.localStorage,
  createBinaryStore: createHostBinaryStore,
  normalizeBinary, blobToDataUrl, readImageBinaryDimensions,
  resolveLegacyImageScope: (entry, options) => ({ ...entry, projectId: entry.projectId ?? options.projectId, purpose: entry.mediaPurpose || entry.purpose || options.purpose, sourceRefs: entry.sourceRefs ?? options.sourceRefs })
})

// Maintain Core's storage port and prefer its IndexedDB bytes. Never look up
// cache entries without matching live metadata, including after a deletion.
function createHostBinaryStore(options) {
  const store = createIndexedDbBinaryStore(options)
  if (!comicImageCache.enabled || options?.indexedDBImpl) return store
  return recoverComicImages(store, comicImageCache, id => listMediaAssets({ purpose: 'comic-panel' }).find(asset => asset.id === id))
}

// Different Core reads can create different port instances. Share only the
// in-flight recovery, never a second copy of the media catalog or image data.
const pendingReads = new Map()
const cacheOnly = new Set()
export const isComicCacheOnly = id => cacheOnly.has(id)

export function recoverComicImages(store, cache, lookup) {
  function invalidate(id) {
    pendingReads.delete(id)
    cacheOnly.delete(id)
  }
  async function recover(id, asset, task) {
    const stillOwned = () => {
      if (pendingReads.get(id) !== task) return false
      const current = lookup(id)
      return current?.projectId === asset.projectId &&
        current?.generationParams?.comicImageSha256 === asset.generationParams.comicImageSha256
    }
    const copy = await cache.read(asset)
    if (!copy || !stillOwned()) return null
    try {
      const existing = await store.restoreMissing(id, copy, stillOwned)
      if (!stillOwned()) return null
      cacheOnly.delete(id)
      return existing ?? copy
    } catch {
      if (!stillOwned()) return null
      cacheOnly.add(id)
      return copy
    }
  }
  return {
    ...store,
    async get(id) {
      let originalError
      try {
        const blob = await store.get(id)
        if (blob) {
          cacheOnly.delete(id)
          return blob
        }
      } catch (error) { originalError = error }
      const asset = lookup(id)
      if (!asset?.generationParams?.comicImageSha256) {
        if (originalError) throw originalError
        return null
      }
      let task = pendingReads.get(id)
      if (!task) {
        task = {}
        pendingReads.set(id, task)
        task.promise = recover(id, asset, task).finally(() => {
          if (pendingReads.get(id) === task) pendingReads.delete(id)
        })
      }
      const restored = await task.promise
      if (!restored && originalError) throw originalError
      return restored
    },
    put(id, blob) {
      invalidate(id)
      return store.put(id, blob)
    },
    async delete(id) {
      const asset = lookup(id)
      invalidate(id)
      await store.delete(id)
      await cache.forget(asset)
    }
  }
}
