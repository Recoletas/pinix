import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Capacitor } from '@capacitor/core'
import { sha256HexOfBytes, utf8Bytes, fileFingerprint } from '../../services/storage/backupHash'
import { bytesToBase64 } from '../files/mobileDocumentFiles'

const folder = 'writing'
const nameFor = (key) => sha256HexOfBytes(utf8Bytes(key))
const snapshot = (name, seq) => folder + '/' + name + '-' + seq + '.json'
const photoPath = (hash) => folder + '/image-' + hash

// Immutable filenames let cold start compare revision numbers without decoding every chapter.
export function nativeWritingFiles(fs = Filesystem) {
  const data = { directory: Directory.Data }
  const versions = new Map()
  const photos = new Set()
  const unlink = (path) => fs.deleteFile({ ...data, path })

  async function replace(path, value, encoding, hash) {
    const temp = path + '.part'
    await fs.writeFile({ ...data, path: temp, data: value, encoding })
    if (hash && (await fileFingerprint(await readBinary(temp))) !== hash) {
      await unlink(temp)
      throw Error('参考图复制不完整，请重新选择。')
    }
    await fs.rename({ ...data, toDirectory: Directory.Data, from: temp, to: path })
  }

  async function scan() {
    versions.clear()
    photos.clear()
    const root = await fs.readdir({ ...data, path: '' })
    if (!root.files.some((file) => file.name === folder)) {
      await fs.mkdir({ ...data, path: folder })
    }
    const { files } = await fs.readdir({ ...data, path: folder })
    for (const { name } of files) {
      const match = /^([a-f0-9]{64})-(\d+)\.json$/.exec(name)
      if (match) {
        const [, id, number] = match
        const previous = versions.get(id)
        if (previous) await unlink(snapshot(id, Math.min(previous, Number(number))))
        versions.set(id, Math.max(previous || 0, Number(number)))
      } else if (/^image-[a-f0-9]{64}$/.test(name)) photos.add(name.slice(6))
      else if (name.endsWith('.part')) await unlink(folder + '/' + name)
    }
  }

  async function record(row) {
    const name = nameFor(row.key)
    const previous = versions.get(name)
    if (previous >= row.seq) return
    await replace(snapshot(name, row.seq), JSON.stringify(row), Encoding.UTF8)
    versions.set(name, row.seq)
    if (previous) await unlink(snapshot(name, previous))
  }

  async function reconcile(heads, read, restore, pending) {
    await scan()
    const local = new Map(heads.map((item) => [nameFor(item.key), item]))
    for (const [name, seq] of versions) {
      if (seq <= (local.get(name)?.seq || 0)) continue
      const path = snapshot(name, seq)
      const file = await fs.readFile({ ...data, path, encoding: Encoding.UTF8 })
      const row = JSON.parse(file.data)
      if (nameFor(row.key) !== name || row.seq !== seq) throw Error('写作恢复文件的编号或版本不符。')
      await restore(row)
    }
    for (const [name, head] of local) {
      if ((versions.get(name) || 0) < head.seq) pending.set(head.key, await read(head.key))
    }
  }

  async function readBinary(path, type) {
    // Local WebView file handler. Never round-trip a photo as a base64 JavaScript string.
    const { uri } = await fs.getUri({ ...data, path })
    const file = await fetch(Capacitor.convertFileSrc(uri), { cache: 'no-store' })
    if (!file.ok) throw Error('找不到参考图原件，请从备份恢复。')
    const blob = await file.blob()
    return type && type !== blob.type ? blob.slice(0, blob.size, type) : blob
  }
  const readPhoto = (photo) => readBinary(photoPath(photo.hash), photo.type)

  async function storePhoto(hash, blob) {
    if (photos.has(hash)) return
    const encoded = bytesToBase64(new Uint8Array(await blob.arrayBuffer()))
    await replace(photoPath(hash), encoded, undefined, hash)
    photos.add(hash)
  }

  async function forgetPhoto(hash) {
    if (!photos.has(hash)) return
    await unlink(photoPath(hash))
    photos.delete(hash)
  }

  return { reconcile, record, photoPath, readPhoto, storePhoto, forgetPhoto, photos }
}
