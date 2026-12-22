import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { mkdir, readFile, open, readdir, rm, stat } from 'node:fs/promises'
import { check, env, rows } from './database.mjs'

// A private spool is deliberately outside the web root and pg_dump. A restored
// database cannot reconstruct a purged chapter from an old receipt.
const parent = env.PINIX_PRIVATE_DIR || join(homedir(), '.pinix', 'private')
const database = new URL(env.DATABASE_URL)
const namespace = Buffer.from(database.host + database.pathname).toString('base64url')
const root = resolve(parent, 'relay-v1', namespace)
const pathFor = (binding, id) => join(root, binding, id + (id.length === 64 ? '.bin' : '.json'))
export const digestOf = (bytes) => createHash('sha256').update(bytes).digest('hex')
export async function createBox(id) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  await mkdir(join(root, id), { mode: 0o700 })
}
export async function storeTransfer(binding, id, bytes) {
  const file = pathFor(binding, id)
  // An absent box on a restored or retired server cannot be silently reopened.
  check(
    (
      await stat(dirname(file)).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
    )?.isDirectory(),
    '接力文件已清理，请关闭后重新绑定。',
    410,
  )
  const writer = await open(file, 'wx', 0o600)
  try {
    await writer.writeFile(bytes)
    await writer.sync()
  } finally {
    await writer.close()
  }
}
export async function loadBytes(row) {
  let bytes
  try {
    bytes = await readFile(pathFor(row.binding, row.id))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    check(false, '这份私稿已被清理，请从原设备重新发送。', 410)
  }
  check(
    bytes.length === row.bytes && digestOf(bytes) === row.digest,
    '接力文件不完整，请从原设备重新发送。',
    409,
  )
  return bytes
}
export async function loadTransfer(row) {
  return JSON.parse((await loadBytes(row)).toString())
}
export const clearTransfer = ({ binding, id }) => rm(pathFor(binding, id), { force: true })
export const clearBox = (id) => rm(join(root, id), { recursive: true, force: true })

// A crash after creating a file but before the database commits must leave
// neither retrievable payloads nor space leaks. Only touch managed entries.
export async function clearOrphans(db) {
  const boxes = await readdir(root, { withFileTypes: true }).catch((e) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
  if (!boxes.length) return
  const live = new Set(
    (await rows(db, 'SELECT id FROM private_relays WHERE closed_at IS NULL')).map((row) => row.id),
  )
  const pending = new Set(
    (
      await rows(
        db,
        "SELECT binding,id::text FROM private_transfers WHERE status='pending' UNION ALL SELECT binding, hash FROM private_originals WHERE ready",
      )
    ).map((row) => pathFor(row.binding, row.id)),
  )
  for (const entry of boxes) {
    if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue
    if (!live.has(entry.name)) {
      await clearBox(entry.name)
      continue
    }
    const dir = join(root, entry.name)
    for (const name of await readdir(dir)) {
      const path = join(dir, name)
      if (/^(?:[a-f0-9-]{36}\.json|[a-f0-9]{64}\.bin)$/.test(name) && !pending.has(path))
        await rm(path, { force: true })
    }
  }
}
