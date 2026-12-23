import Dexie from 'dexie'
import { isNativePlatform } from '../runtime'
import { nativeWritingFiles } from './nativeWritingFiles'
import {
  writingLedgerSchema,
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
  const db = new Dexie(name)
  db.version(1).stores({
    items: 'key',
    heads: 'key, kind, bookId, *images',
    photos: '',
  })
  db.version(2)
    .stores(writingLedgerSchema)
    .upgrade(async (tx) => {
      // Index the old chapter structure once. Preserve last-opened positions and the
      // exact revision in Android's recovery files, without rewriting any manuscript.
      const heads = tx.table('heads')
      for (const head of await heads.where('kind').anyOf('book', 'chapter').toArray()) {
        const row = await tx.table('items').get(head.key)
        await heads.put({ ...summarize(row), opened: head.opened })
      }
    })
  // Private Q&A is device and account specific. Never serialize it into a
  // manuscript, native recovery file, publication, relay or book backup.
  db.version(3).stores({ discussions: '[owner+target],target' })
  const worldTables = [db.items, db.heads, ...ledgerTables]
  const read = (key) => db.items.get(key)
  const list = () => db.heads.toArray()
  const put = (row) => Promise.all([db.items.put(row), db.heads.put(summarize(row))])
  // Android keeps the ledger in the same atomic recovery file as its worldbook.
  // Dexie holds only the indexed Core tables, never a duplicate JSON ledger.
  const recovery = async (row) =>
    row?.kind === 'worldbook' ? { ...row, ledger: await collectBookLedger(db, row.bookId) } : row
  async function restore({ ledger, ...row }) {
    if (row.removedWorld) await clearBookLedger(db, row.removedWorld)
    if (row.kind === 'worldbook') {
      await clearBookLedger(db, row.bookId)
      await restoreBookLedger(db, row.bookId, ledger)
    }
    await put(row)
  }
  const referenced = (hash) => db.heads.where('images').equals(hash).count()
  const pending = new Map()
  const garbage = new Set()
  let opening, active

  async function start() {
    await db.open()
    if (!native) return
    await native.reconcile(
      await list(),
      (key) => db.transaction('r', worldTables, async () => recovery(await read(key))),
      (row) =>
        db.transaction(
          'rw',
          row.kind === 'worldbook' || row.removedWorld ? worldTables : [db.items, db.heads],
          () => restore(row),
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
    const tables = [...(withLedger ? worldTables : [db.items, db.heads]), db.photos, db.discussions]
    const commit = () =>
      db.transaction('rw', tables, async () => {
        const save = async ({ ledger, ...row }, previous) => {
          const next = { ...row, seq: (previous?.seq || 0) + 1 }
          if (!row.value) await db.discussions.where('target').equals(row.key).delete()
          if (ledger) await restoreBookLedger(db, row.bookId, ledger)
          if (!row.value && previous?.kind === 'worldbook') {
            next.removedWorld = previous.bookId
            await clearBookLedger(db, previous.bookId)
          }
          if (native && row.photos.some((photo) => photo.path !== native.photoPath(photo.hash))) {
            next.photos = row.photos.map((photo) => ({ ...photo, path: native.photoPath(photo.hash) }))
          }
          await put(next)
          if (native) edits.set(row.key, await recovery(next))
          for (const photo of previous?.photos || []) {
            if (!next.photos.some((p) => p.hash === photo.hash)) detached.add(photo.hash)
          }
          return next
        }
        const value = await change({ read, save, list, referenced, db: withLedger ? db : undefined })
        if (!native) {
          for (const [hash, blob] of originals) {
            if ((await referenced(hash)) && !(await db.photos.where(':id').equals(hash).count())) {
              await db.photos.add(blob, hash)
            }
          }
          for (const hash of detached) if (!(await referenced(hash))) await db.photos.delete(hash)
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
    const blob = native ? await native.readPhoto(photo) : await db.photos.get(photo.hash)
    if (!blob) throw Error('找不到参考图原件，请从备份恢复。')
    return blob
  }

  async function snapshot(choose, withLedger = false) {
    await ready()
    return db.transaction('r', withLedger ? worldTables : [db.items, db.heads], () =>
      choose({ read, list, db: withLedger ? db : undefined }),
    )
  }
  async function openEntry(key) {
    await ready()
    return db
      .transaction('rw', db.items, db.heads, async () => {
        const row = await read(key)
        if (row?.value) await db.heads.update(key, { opened: Date.now() })
        return row
      })
      .catch((error) => {
        if (error.name !== 'QuotaExceededError') throw error
        return read(key)
      })
  }
  async function discussion(owner, target) {
    await ready()
    return (await db.discussions.get([owner, target]))?.turns || []
  }
  async function changeDiscussion({ owner, target, last, turn }) {
    await ready()
    return db.transaction('rw', db.discussions, db.heads, async () => {
      const key = [owner, target]
      const turns = (await db.discussions.get(key))?.turns || []
      if (turns.at(-1)?.id !== last) throw Error('对话已在其他窗口更新，重新打开助手即可查看。')
      if (!turn) return db.discussions.delete(key)
      if (target !== 'writing' && !(await db.heads.get(target))?.kind) throw Error('这份稿件已移除。')
      await db.discussions.put({ owner, target, turns: [...turns, turn].slice(-20) })
    })
  }
  return { ready, snapshot, write, readPhoto, flush, openEntry, discussion, changeDiscussion }
}
