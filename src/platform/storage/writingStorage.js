import { deviceDatabase, removeByIndex, transaction } from './deviceDatabase'
import { ledgerPort } from './ledgerPort'
import { isNativePlatform } from '../runtime'
import { nativeWritingFiles } from './nativeWritingFiles'
import {
  createLedgerStores,
  ledgerTables,
  collectBookLedger,
  restoreBookLedger,
  clearBookLedger,
} from './writingLedger'

// The reading account and network origin have no access to this device's private manuscripts.
export function createWritingStorage({
  name = 'pinix-writing',
  native = isNativePlatform() ? nativeWritingFiles() : null,
  summarize,
}) {
  const open = deviceDatabase(name, 30, async (db, from, tx) => {
    if (!from) {
      db.createObjectStore('items', { keyPath: 'key' })
      const heads = db.createObjectStore('heads', { keyPath: 'key' })
      heads.createIndex('kind', 'kind')
      heads.createIndex('bookId', 'bookId')
      heads.createIndex('images', 'images', { multiEntry: true })
      db.createObjectStore('photos')
    }
    if (from < 20) createLedgerStores(db)
    db.createObjectStore('discussions', { keyPath: ['owner', 'target'] }).createIndex('target', 'target')
    if (from && from < 20) {
      const heads = tx.objectStore('heads')
      for (const kind of ['book', 'chapter']) {
        for (const head of await heads.index('kind').getAll(kind)) {
          const row = await tx.objectStore('items').get(head.key)
          await heads.put({ ...summarize(row), opened: head.opened })
        }
      }
    }
  })

  const records = ['items', 'heads']
  const worldTables = [...records, ...ledgerTables]
  async function run(stores, mode, action) {
    return transaction(await open(), stores, mode, (tx) => {
      const items = tx.objectStore('items')
      const heads = tx.objectStore('heads')
      return action({
        tx,
        db: stores.includes('ledgerMeta') ? ledgerPort(tx) : undefined,
        read: (key) => items.get(key),
        list: () => heads.getAll(),
        referenced: (hash) => heads.index('images').count(hash),
        put: (row) => Promise.all([items.put(row), heads.put(summarize(row))]),
      })
    })
  }
  const referenced = async (hash) => (await open()).countFromIndex('heads', 'images', hash)
  // A worldbook and its ledger share one atomic Android recovery file.
  const recovery = async (db, row) =>
    row?.kind === 'worldbook' ? { ...row, ledger: await collectBookLedger(db, row.bookId) } : row
  async function restore({ db, put }, { ledger, ...row }) {
    if (row.removedWorld) await clearBookLedger(db, row.removedWorld)
    if (row.kind === 'worldbook') {
      await clearBookLedger(db, row.bookId)
      await restoreBookLedger(db, row.bookId, ledger)
    }
    await put(row)
  }
  const pending = new Map()
  const garbage = new Set()
  let opening, active

  async function start() {
    const db = await open()
    if (!native) return
    await native.reconcile(
      await db.getAll('heads'),
      (key) => run(worldTables, 'readonly', async ({ db, read }) => recovery(db, await read(key))),
      (row) =>
        run(row.kind === 'worldbook' || row.removedWorld ? worldTables : records, 'readwrite', (scope) =>
          restore(scope, row),
        ),
      pending,
    )
    for (const hash of native.photos) if (!(await referenced(hash))) garbage.add(hash)
  }

  function ready() {
    opening ??= start().catch((error) => {
      opening = null
      throw error
    })
    return opening
  }

  // A transaction can land while an earlier native write is in flight. Only retire its own revision.
  async function drain() {
    while (pending.size) {
      const [key, row] = pending.entries().next().value
      await native.record(row)
      if (pending.get(key) === row) pending.delete(key)
    }
    for (const hash of garbage) {
      if (!(await referenced(hash))) await native.forgetPhoto(hash)
      garbage.delete(hash)
    }
  }
  async function flush() {
    await ready()
    while (pending.size || garbage.size) {
      active ??= drain().finally(() => {
        active = null
      })
      await active
    }
  }

  async function write(change, originals = new Map(), withLedger = false) {
    await ready()
    const edits = new Map()
    const detached = new Set()
    const tables = [...(withLedger ? worldTables : records), 'photos', 'discussions']
    const commit = () =>
      run(tables, 'readwrite', async ({ tx, db, read, put, list, referenced }) => {
        const photos = tx.objectStore('photos')
        const save = async ({ ledger, ...row }, previous) => {
          const next = { ...row, seq: (previous?.seq || 0) + 1 }
          if (!row.value) await removeByIndex(tx.objectStore('discussions'), 'target', row.key)
          if (ledger) await restoreBookLedger(db, row.bookId, ledger)
          if (!row.value && previous?.kind === 'worldbook') {
            next.removedWorld = previous.bookId
            await clearBookLedger(db, previous.bookId)
          }
          if (native && row.photos.some((photo) => photo.path !== native.photoPath(photo.hash))) {
            next.photos = row.photos.map((photo) => ({ ...photo, path: native.photoPath(photo.hash) }))
          }
          await put(next)
          if (native) edits.set(row.key, await recovery(db, next))
          for (const photo of previous?.photos || []) {
            if (!next.photos.some((p) => p.hash === photo.hash)) detached.add(photo.hash)
          }
          return next
        }
        const value = await change({ read, save, list, referenced, db })
        if (!native) {
          for (const [hash, blob] of originals) {
            if ((await referenced(hash)) && !(await photos.count(hash))) {
              await photos.add(blob, hash)
            }
          }
          for (const hash of detached) if (!(await referenced(hash))) await photos.delete(hash)
        }
        return value
      })
    if (!native) return commit()
    let result
    try {
      for (const [hash, blob] of originals) await native.storePhoto(hash, blob)
      result = await commit()
    } catch (error) {
      for (const hash of originals.keys()) garbage.add(hash)
      throw error
    }
    for (const [key, row] of edits) pending.set(key, row)
    for (const hash of detached) garbage.add(hash)
    try {
      await flush()
    } catch (cause) {
      const error = new Error('本机记录已写入，恢复文件未写完。请检查剩余空间后重试。', { cause })
      error.committed = result
      throw error
    }
    return result
  }

  async function readPhoto(photo) {
    const blob = native ? await native.readPhoto(photo) : await (await open()).get('photos', photo.hash)
    if (!blob) throw Error('找不到参考图原件，请从备份恢复。')
    return blob
  }

  async function snapshot(choose, withLedger = false) {
    await ready()
    return run(withLedger ? worldTables : records, 'readonly', ({ db, read, list }) => choose({ read, list, db }))
  }
  async function openEntry(key) {
    await ready()
    const db = await open()
    try {
      return await transaction(db, records, 'readwrite', async (tx) => {
        const row = await tx.objectStore('items').get(key)
        if (row?.value) {
          const heads = tx.objectStore('heads')
          const head = await heads.get(key)
          if (head) await heads.put({ ...head, opened: Date.now() })
        }
        return row
      })
    } catch (error) {
      if (error.name !== 'QuotaExceededError') throw error
      return db.get('items', key)
    }
  }
  async function discussion(owner, target) {
    await ready()
    return (await (await open()).get('discussions', [owner, target]))?.turns || []
  }
  async function changeDiscussion({ owner, target, last, turn }) {
    await ready()
    return transaction(await open(), ['discussions', 'heads'], 'readwrite', async (tx) => {
      const discussions = tx.objectStore('discussions')
      const key = [owner, target]
      const turns = (await discussions.get(key))?.turns || []
      if (turns.at(-1)?.id !== last) throw Error('对话已在其他窗口更新，重新打开助手即可查看。')
      if (!turn) return discussions.delete(key)
      if (target !== 'writing' && !(await tx.objectStore('heads').get(target))?.kind) throw Error('这份稿件已移除。')
      await discussions.put({ owner, target, turns: [...turns, turn].slice(-20) })
    })
  }
  return { ready, snapshot, write, readPhoto, flush, openEntry, discussion, changeDiscussion }
}
