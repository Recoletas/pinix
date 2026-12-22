import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { isNativePlatform } from '../runtime.js'

function safeFilename(filename) {
  return String(filename || 'pinax-export.txt').replace(/[\\/:*?"<>|]+/g, '_')
}

function bytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

async function writeAndShare({ data, filename, mimeType, encoding }) {
  if (!isNativePlatform()) return { ok: false, handled: false }
  const path = `exports/${Date.now()}-${safeFilename(filename)}`
  try {
    const file = { path, data, directory: Directory.Cache, recursive: true }
    if (encoding) file.encoding = encoding
    await Filesystem.writeFile(file)
    const uri = await Filesystem.getUri({ path, directory: Directory.Cache })
    await Share.share({ title: safeFilename(filename), url: uri.uri, dialogTitle: '导出作品' })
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
  return writeAndShare({
    data: String(content ?? ''),
    filename,
    mimeType,
    encoding: Encoding.UTF8
  })
}

export async function exportBinaryDocument(bytes, filename, mimeType = 'application/octet-stream') {
  return writeAndShare({
    data: bytesToBase64(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)),
    filename,
    mimeType
  })
}
