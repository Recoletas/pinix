import Dexie from 'dexie'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { bytesToBase64 } from '../files/mobileDocumentFiles'
import { isNativePlatform } from '../runtime'

const db = new Dexie('pinix-reading')
db.version(1).stores({ books: 'id,&fingerprint', texts: 'id' })
const directory = Directory.Data
const pathFor = (id) => 'reading/' + id + '.txt'
const pending = new Set()

export function blobSource(file) {
  return {
    size: file.size,
    async read(offset, length) {
      return new Uint8Array(await file.slice(offset, offset + length).arrayBuffer())
    },
  }
}

function nativeSource(id, size) {
  const path = pathFor(id)
  return {
    size,
    async read(offset, length) {
      const { data } = await Filesystem.readFile({ directory, path, offset, length })
      return Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    },
  }
}

// Only files from an interrupted import/removal can lack a shelf entry.
// The app owns this directory. No storage permission or external file handles.
async function cleanStaging() {
  const root = await Filesystem.readdir({ directory, path: '' })
  if (!root.files.some((f) => f.name === 'reading')) return
  const { files } = await Filesystem.readdir({ directory, path: 'reading' })
  for (const { name } of files) {
    const id = /^([a-f\d-]{36})\.txt$/.exec(name)?.[1]
    if (id && !pending.has(id) && !(await db.books.get(id))) {
      await Filesystem.deleteFile({ directory, path: pathFor(id) })
    }
  }
}

let cleaned
export const readingFiles = {
  async list() {
    if (isNativePlatform()) await (cleaned ??= cleanStaging())
    return db.books.toArray()
  },
  info: (id) => db.books.get(id),
  async change(id, patch) {
    if (!(await db.books.update(id, patch))) throw Error('本书已从本机移除。')
  },
  async open(id) {
    const item = await db.texts.get(id)
    if (!item) throw Error('本书已从本机移除。')
    const source = item.file ? blobSource(item.file) : nativeSource(id, item.index.size)
    return { index: item.index, source }
  },
  async stage(id, file, prepare) {
    let created = false,
      saved = false
    const path = pathFor(id)
    async function copy(bytes) {
      const data = bytesToBase64(bytes)
      if (created) await Filesystem.appendFile({ directory, path, data })
      else {
        await Filesystem.writeFile({ directory, path, data, recursive: true })
        created = true
      }
    }
    pending.add(id)
    try {
      const native = isNativePlatform()
      const { info, index, signal } = await prepare(blobSource(file), native ? copy : null)
      if (native && (await Filesystem.stat({ directory, path })).size !== file.size)
        throw Error('原文件没有复制完整。')
      const result = await db.transaction('rw', db.books, db.texts, async () => {
        signal.throwIfAborted()
        const existing = await db.books.get({ fingerprint: info.fingerprint })
        if (existing) return existing
        await db.books.add(info)
        await db.texts.add({ id, index, file: native ? null : file.slice() })
        signal.throwIfAborted()
        return info
      })
      saved = result.id === id
      return result
    } finally {
      pending.delete(id)
      if (created && !saved) await Filesystem.deleteFile({ directory, path })
    }
  },
  async remove(id) {
    await db.transaction('rw', db.books, db.texts, () =>
      Promise.all([db.books.delete(id), db.texts.delete(id)]),
    )
    if (isNativePlatform()) await Filesystem.deleteFile({ directory, path: pathFor(id) })
  },
  async replaceIndex(id, index, changes) {
    return db.transaction('rw', db.books, db.texts, async () => {
      await this.change(id, changes)
      await db.texts.update(id, { index })
    })
  },
}
