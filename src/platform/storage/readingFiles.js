import Dexie from 'dexie'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { bytesToBase64 } from '../files/mobileDocumentFiles'
import { isNativePlatform } from '../runtime'

const db = new Dexie('pinix-reading')
db.version(1).stores({ books: 'id,&fingerprint', texts: 'id' })
db.version(2).stores({ studies: '[book+owner],book' })
const disk = isNativePlatform() ? Filesystem : null
const directory = disk && Directory.Data
const pathFor = (id) => 'reading/' + id + '.txt'
const pending = new Set()

function current(book, version) {
  if (!book) throw Error('本书已从本机移除。')
  if ((book.version || 0) !== version) throw Error('本书编码已更改，请重新打开。')
}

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
      const { data } = await disk.readFile({ directory, path, offset, length })
      return Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    },
  }
}

// Only files from an interrupted import/removal can lack a shelf entry.
// The app owns this directory. No storage permission or external file handles.
async function cleanStaging() {
  const root = await disk.readdir({ directory, path: '' })
  if (!root.files.some((f) => f.name === 'reading')) return
  const { files } = await disk.readdir({ directory, path: 'reading' })
  for (const { name } of files) {
    const id = /^([a-f\d-]{36})\.txt$/.exec(name)?.[1]
    if (id && !pending.has(id) && !(await db.books.get(id))) {
      await disk.deleteFile({ directory, path: pathFor(id) })
    }
  }
}

let cleaned
export const readingFiles = {
  async study(info, owner, edit) {
    return db.transaction(edit ? 'rw' : 'r', db.books, db.studies, async () => {
      const book = await db.books.get(info.id)
      current(book, info.version || 0)
      const state = (await db.studies.get([info.id, owner])) ||
        { book: info.id, owner, done: [], notes: [], receipts: [] }
      if (edit) {
        edit(state, book)
        await db.studies.put(state)
      }
      return state
    })
  },
  async list() {
    if (disk) await (cleaned ??= cleanStaging())
    return db.books.toArray()
  },
  info: (id) => db.books.get(id),
  async change(id, patch, version = 0) {
    return db.transaction('rw', db.books, async () => {
      const book = await db.books.get(id)
      current(book, version)
      const changes = typeof patch === 'function' ? patch(book) : patch
      await db.books.put({ ...book, ...changes })
      return changes
    })
  },
  async open(id) {
    const [info, item] = await db.transaction('r', db.books, db.texts, () =>
      Promise.all([db.books.get(id), db.texts.get(id)]),
    )
    if (!info || !item) throw Error('本书已从本机移除。')
    if (!item.file && !disk) throw Error('本机缺少原文件。')
    const source = disk && !item.file ? nativeSource(id, item.index.size) : blobSource(item.file)
    return { info, index: item.index, source }
  },
  async stage(id, file, prepare) {
    let created = false,
      saved = false
    const path = pathFor(id)
    async function copy(bytes) {
      const data = bytesToBase64(bytes)
      if (created) await disk.appendFile({ directory, path, data })
      else {
        await disk.writeFile({ directory, path, data, recursive: true })
        created = true
      }
    }
    pending.add(id)
    try {
      const { info, index, signal } = await prepare(blobSource(file), disk ? copy : null)
      if (disk && (await disk.stat({ directory, path })).size !== file.size)
        throw Error('原文件没有复制完整。')
      const result = await db.transaction('rw', db.books, db.texts, async () => {
        signal.throwIfAborted()
        const existing = await db.books.get({ fingerprint: info.fingerprint })
        if (existing) return existing
        await db.books.add(info)
        await db.texts.add({ id, index, file: disk ? null : file.slice() })
        signal.throwIfAborted()
        return info
      })
      saved = result.id === id
      return result
    } finally {
      pending.delete(id)
      if (disk && created && !saved) await disk.deleteFile({ directory, path })
    }
  },
  async remove(id) {
    await db.transaction('rw', db.books, db.texts, db.studies, () =>
      Promise.all([db.books.delete(id), db.texts.delete(id), db.studies.where('book').equals(id).delete()]),
    )
    if (disk) await disk.deleteFile({ directory, path: pathFor(id) })
  },
  async replaceIndex(id, index, changes, version) {
    return db.transaction('rw', db.books, db.texts, db.studies, async () => {
      await this.change(id, changes, version)
      await db.studies.where('book').equals(id).delete()
      await db.texts.update(id, { index })
    })
  },
}
