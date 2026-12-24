import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { registerPlugin } from '@capacitor/core'
import { currentPlatform, isNativePlatform } from '../runtime.js'

const documents = isNativePlatform() ? registerPlugin('PinixDocuments') : null

function safeFilename(filename) {
  return String(filename || 'pinax-export.txt').replace(/[\\/:*?"<>|]+/g, '_')
}

export function bytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

async function writeDocument({ data, filename, mimeType, encoding, share = false }) {
  if (!isNativePlatform()) return { ok: false, handled: false }
  const name = safeFilename(filename)
  const ticket = !share && currentPlatform() === 'android' ? crypto.randomUUID() : null
  const path = ticket ? 'exports/' + ticket : `exports/${Date.now()}-${name}`
  try {
    const file = { path, data, directory: Directory.Cache, recursive: true }
    if (encoding) file.encoding = encoding
    await Filesystem.writeFile(file)
    if (ticket) {
      try {
        const result = await documents.saveAs({ ticket, name, type: mimeType.split(';')[0] })
        return { ok: !result?.canceled, handled: true, canceled: !!result?.canceled, mimeType }
      } finally {
        await Filesystem.deleteFile({ path, directory: Directory.Cache })
      }
    }
    const uri = await Filesystem.getUri({ path, directory: Directory.Cache })
    await Share.share({ title: name, url: uri.uri, dialogTitle: '导出作品' })
    return { ok: true, handled: true, path, mimeType }
  } catch (error) {
    if (error.message === 'Share canceled') {
      await Filesystem.deleteFile({ path, directory: Directory.Cache })
      return { ok: false, handled: true, canceled: true, error }
    }
    return { ok: false, handled: true, error }
  }
}

export async function exportTextDocument(content, filename, mimeType = 'text/plain;charset=utf-8') {
  return writeDocument({
    data: String(content ?? ''),
    filename,
    mimeType,
    encoding: Encoding.UTF8
  })
}

export async function exportBinaryDocument(bytes, filename, mimeType = 'application/octet-stream', { share } = {}) {
  if (bytes instanceof Blob) bytes = await bytes.arrayBuffer()
  return writeDocument({
    share,
    data: bytesToBase64(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)),
    filename,
    mimeType
  })
}
