import { deviceDatabase, removeByIndex, transaction } from './deviceDatabase'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { bytesToBase64 } from '../files/mobileDocumentFiles'
import { isNativePlatform } from '../runtime'

const open = deviceDatabase('pinix-reading', 20, (db, from) => {
  if (!from) {
    db.createObjectStore('books', { keyPath: 'id' }).createIndex('fingerprint', 'fingerprint', { unique: true })
    db.createObjectStore('texts', { keyPath: 'id' })
  }
  db.createObjectStore('studies', { keyPath: ['book', 'owner'] }).createIndex('book', 'book')
})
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
    if (id && !pending.has(id) && !(await (await open()).get('books', id))) {
      await disk.deleteFile({ directory, path: pathFor(id) })
    }
  }
}

let cleaned
export const readingFiles = {
  async study(info, owner, edit) {
    return transaction(await open(), ['books', 'studies'], edit ? 'readwrite' : 'readonly', async (tx) => {
      const studies = tx.objectStore('studies')
      const book = await tx.objectStore('books').get(info.id)
      current(book, info.version || 0)
      const state = (await studies.get([info.id, owner])) ||
        { book: info.id, owner, done: [], notes: [], receipts: [] }
      if (edit) {
        edit(state, book)
        await studies.put(state)
      }
      return state
    })
  },
  async list() {
    if (disk) await (cleaned ??= cleanStaging())
    return (await open()).getAll('books')
  },
  info: async (id) => (await open()).get('books', id),
  async change(id, patch, version = 0) {
    return transaction(await open(), 'books', 'readwrite', (tx) => changeBook(tx, id, patch, version))
  },
  async open(id) {
    const [info, item] = await transaction(await open(), ['books', 'texts'], 'readonly', (tx) =>
      Promise.all([tx.objectStore('books').get(id), tx.objectStore('texts').get(id)]),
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
      const result = await transaction(await open(), ['books', 'texts'], 'readwrite', async (tx) => {
        const books = tx.objectStore('books')
        signal.throwIfAborted()
        const existing = await books.index('fingerprint').get(info.fingerprint)
        if (existing) return existing
        await books.add(info)
        await tx.objectStore('texts').add({ id, index, file: disk ? null : file.slice() })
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
    await transaction(await open(), ['books', 'texts', 'studies'], 'readwrite', (tx) =>
      Promise.all([
        tx.objectStore('books').delete(id),
        tx.objectStore('texts').delete(id),
        removeByIndex(tx.objectStore('studies'), 'book', id),
      ]),
    )
    if (disk) await disk.deleteFile({ directory, path: pathFor(id) })
  },
  async replaceIndex(id, index, changes, version) {
    return transaction(await open(), ['books', 'texts', 'studies'], 'readwrite', async (tx) => {
      await changeBook(tx, id, changes, version)
      await removeByIndex(tx.objectStore('studies'), 'book', id)
      const texts = tx.objectStore('texts')
      const text = await texts.get(id)
      if (!text) throw Error('本机缺少原文件。')
      await texts.put({ ...text, index })
    })
  },
}

async function changeBook(tx, id, patch, version) {
  const books = tx.objectStore('books')
  const book = await books.get(id)
  current(book, version)
  const changes = typeof patch === 'function' ? patch(book) : patch
  await books.put({ ...book, ...changes })
  return changes
}
