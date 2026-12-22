import { z } from 'zod'
import sharp from 'sharp'
import { raw } from 'express'
import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { check, one, rows } from './database.mjs'
import { clearTransfer, digestOf, loadBytes, storeTransfer } from './privateFiles.mjs'

const hash = z.string().regex(/^[a-f0-9]{64}$/)
const types = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
const limit = 20 * 1024 * 1024
const file = z.strictObject({ hash, type: z.enum(types), size: z.int().positive().max(limit) })
const unique = (items) => items.length === new Set(items.map((p) => p.hash)).size
const position = z.strictObject({
  placement: z.uuid(),
  after: z.int().nonnegative(),
  caption: z.string().max(300),
})
export const pictures = z
  .array(
    file.extend({
      generated: z.literal(true).optional(),
      placements: z.array(position).max(100),
    }),
  )
  .min(1)
  .max(40)
  .refine(unique)
export const proof = z.array(hash).max(40).optional()
export const stage = z.strictObject({
  id: z.uuid(),
  side: z.enum(['phone', 'desktop']),
  open: z.literal(true).optional(),
  files: z.array(file).min(1).max(40).refine(unique),
})
export const readOriginal = raw({ type: types, limit, inflate: false })

async function knownFiles(db, binding, files) {
  const originals = await rows(
    db,
    'SELECT hash,bytes,mime,ready FROM private_originals WHERE binding=$1 AND hash=ANY($2)',
    [binding, files.map((f) => f.hash)],
  )
  for (const found of originals) {
    const entry = files.find((p) => p.hash === found.hash)
    check(entry.size === found.bytes && entry.type === found.mime, '原图格式或大小已变化，请重新选图。', 409)
  }
  return new Map(originals.map((f) => [f.hash, f.ready]))
}

// Reserve bytes before the upload. Staging never exposes a partially uploaded
// chapter to another device. A retry only needs the hashes still missing.
export async function reserve(db, binding, { id, files }, available) {
  const previous = await one(db, 'SELECT status FROM private_transfers WHERE binding=$1 AND id=$2', [
    binding,
    id,
  ])
  if (previous) return { missing: [] }
  const found = await knownFiles(db, binding, files)
  const fresh = files.filter((f) => !found.has(f.hash))
  check(fresh.reduce((n, f) => n + f.size, 0) <= available, '私稿空间不足，请减少图片或先接收待传章节。', 413)
  let until
  for (const original of fresh) {
    const saved = await one(
      db,
      'INSERT INTO private_originals (binding,hash,bytes,mime) VALUES ($1,$2,$3,$4) RETURNING staged_until',
      [binding, original.hash, original.size, original.type],
    )
    until = saved.staged_until
  }
  return { missing: files.filter((f) => !found.get(f.hash)).map((f) => f.hash), until }
}

export async function upload(db, binding, req) {
  const id = hash.parse(req.params.hash)
  const row = await one(db, 'SELECT ready,mime,bytes FROM private_originals WHERE binding=$1 AND hash=$2', [
    binding,
    id,
  ])
  check(row, '原图暂存已到期，请重新发送。', 410)
  const bytes = req.body
  check(
    Buffer.isBuffer(bytes) && row.bytes === bytes.length && digestOf(bytes) === id && req.is(row.mime),
    '图片大小、格式或指纹不符，原件未保存。',
    422,
  )
  if (!row.ready) {
    const info = await sharp(bytes, { limitInputPixels: 100e6 })
      .metadata()
      .catch(() => null)
    const format = info?.format === 'heif' && info.compression === 'av1' ? 'avif' : info?.format
    check(row.mime === 'image/' + format, '无法读取原图，请检查格式或分辨率。', 422)
    // A crash between fsync and COMMIT may have left an unregistered file.
    await clearTransfer({ binding, id })
    await storeTransfer(binding, id, bytes)
    await db.query('UPDATE private_originals SET ready=true WHERE binding=$1 AND hash=$2', [binding, id])
  }
  return { hash: id }
}
export async function attach(db, binding, { pictures, body }) {
  if (!pictures) return []
  const positions = pictures.flatMap((p) => p.placements)
  const count = splitParagraphs(body).length
  check(
    positions.every((p) => p.after < count) &&
      new Set(positions.map((p) => p.placement)).size === positions.length,
    '请重新核对插图所在段落。',
    422,
  )
  const found = await knownFiles(db, binding, pictures)
  check(
    pictures.every((p) => found.get(p.hash)),
    '原图还未传齐，请重试发送。',
    409,
  )
  const keys = [...found.keys()].sort()
  await db.query('UPDATE private_originals SET staged_until=NULL WHERE binding=$1 AND hash=ANY($2)', [
    binding,
    keys,
  ])
  return keys
}
export async function download(db, binding, { change, hash: value }) {
  const row = await one(
    db,
    `SELECT f.binding,f.hash AS id,f.hash AS digest,f.bytes FROM private_originals f
     JOIN private_transfers t ON t.binding=f.binding AND f.hash=ANY(t.originals)
     WHERE t.status='pending' AND t.binding=$1 AND t.id=$2 AND f.hash=$3 AND f.ready`,
    [binding, z.uuid().parse(change), hash.parse(value)],
  )
  check(row)
  return loadBytes(row)
}

export async function collectOriginals(db) {
  const gone = await rows(
    db,
    `DELETE FROM private_originals f WHERE f.staged_until<=now() OR
      (f.staged_until IS NULL AND NOT EXISTS (
       SELECT 1 FROM private_transfers t WHERE t.binding=f.binding AND t.status='pending' AND f.hash=ANY(t.originals)
      )) RETURNING f.binding,f.hash AS id`,
  )
  for (const file of gone) await clearTransfer(file)
}

// A review can be opened without downloading originals or making a public URL.
export function thumbnail(bytes) {
  return sharp(bytes, { limitInputPixels: 100e6 })
    .rotate()
    .resize(640, 480, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 79 })
    .toBuffer()
}
