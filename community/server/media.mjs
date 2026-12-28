import { readFile } from 'node:fs/promises'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { raw } from 'express'
import { z } from 'zod'
import sharp from 'sharp'
import extract from 'png-chunks-extract'
import encode from 'png-chunks-encode'
import text from 'png-chunk-text'
import { check, env, pool, one, transaction } from './database.mjs'
import { participant } from './auth.mjs'
import { isSampleArt } from '../sampleArt.mjs'

function sign(id, version, expires, small) {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update([small ? 'pinix-thumb' : 'pinix-image', id, version, expires].join('/'))
    .digest('base64url')
}
// Only issue short-lived file URLs for projected editions. Files are metadata-free WebP.
export function fileLink(id, work, small = false) {
  if (!id || (work.sample && isSampleArt(id))) return id
  const exp = Math.ceil(Date.now() / 60000) + 60
  return (small ? 'thumb/' : '') + [id, work.version, exp, sign(id, work.version, exp, small)].join('/')
}
const sampleFile = (id) => readFile(new URL('../../public/' + id, import.meta.url))

export function fileRoutes(router) {
  // A reader installed before a new sample picture was bundled asks the community for it.
  router.get('/files/:asset', async (req, res) => {
    const id = req.params.asset
    check(isSampleArt(id), '插图不存在。', 404)
    res.type('webp').send(await sampleFile(id))
  })
  router.get(
    ['/files/:id/:version/:expires/:mac', '/files/thumb/:id/:version/:expires/:mac'],
    async (req, res) => {
      const { id, version, expires, mac } = req.params
      const small = req.path.startsWith('/files/thumb/')
      const valid = sign(id, version, expires, small)
      check(
        Number(expires) > Date.now() / 60000 &&
          Buffer.byteLength(mac) === valid.length &&
          timingSafeEqual(Buffer.from(mac), Buffer.from(valid)),
      )
      const file = await one(
        pool,
        `WITH RECURSIVE lineage AS (
    SELECT work_id,parent_snapshot_id FROM editions WHERE id=$2
    UNION ALL
    SELECT e.work_id,e.parent_snapshot_id FROM editions e JOIN lineage l ON e.id=l.parent_snapshot_id
   )
   SELECT CASE WHEN $3 THEN coalesce(i.thumbnail,i.data) ELSE i.data END AS data FROM images i WHERE i.id=$1 AND NOT EXISTS(
     SELECT 1 FROM lineage l JOIN works w ON l.work_id=w.id WHERE w.hidden OR w.withdrawn_at IS NOT NULL
   )`,
        [id, version, small],
      )
      check(file)
      res.type('webp').send(file.data)
    },
  )
  router.post(
    '/images',
    raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '8mb' }),
    async (req, res) => {
      const user = participant(req)
      check(Buffer.isBuffer(req.body), '请上传 PNG、JPG 或 WebP 图片', 400)
      const pages = await storeImages(req.body, user.id, req.query.comic === '1')
      res.json(pages.length === 1 ? pages[0] : { pages })
    },
  )
  router.get('/images/:id', async (req, res) => {
    const user = participant(req)
    const file = await one(
      pool,
      'SELECT CASE WHEN $3 THEN coalesce(thumbnail,data) ELSE data END AS data,width,height FROM images WHERE id=$1 AND owner=$2',
      [req.params.id, user.id, req.query.thumb === '1'],
    )
    check(file)
    res.json({
      width: file.width,
      height: file.height,
      data: 'data:image/webp;base64,' + file.data.toString('base64'),
    })
  })
}
export async function prepareImages(bytes, comic = false) {
  try {
    const source = sharp(bytes, { limitInputPixels: 32e6 })
    const { format, autoOrient } = await source.metadata()
    if (['jpeg', 'png', 'webp'].includes(format)) {
      const { width, height } = autoOrient
      // Split in source coordinates so narrow, long strips keep their lettering.
      const count = comic && height > 4096 ? Math.ceil(height / Math.min(4096, Math.max(2048, width * 2))) : 1
      check(count <= 40, '这张长图超过 40 页，请分批上传。', 422)
      const pages = []
      for (let i = 0; i < count; i++) {
        const page = source.clone().autoOrient()
        const top = Math.floor((i * height) / count)
        if (count > 1)
          page.extract({ top, left: 0, width, height: Math.floor(((i + 1) * height) / count) - top })
        const { data, info } = await page
          .resize({ width: 2560, height: 4096, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 89 })
          .toBuffer({ resolveWithObject: true })
        const thumbnail = await sharp(data)
          .resize({ width: 720, height: 1000, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer()
        pages.push({ width: info.width, height: info.height, data, thumbnail })
      }
      return pages
    }
  } catch (error) {
    if (error.httpStatus) throw error
    check(false, '图片损坏或分辨率超出 3200 万像素。', 400)
  }
  check(false, '图片损坏、尺寸过大或格式不支持。', 400)
}
export async function insertImage(db, owner, { data, width, height, thumbnail }) {
  const id = randomUUID()
  await db.query('INSERT INTO images(id,owner,data,width,height,thumbnail) VALUES($1,$2,$3,$4,$5,$6)', [
    id,
    owner,
    data,
    width,
    height,
    thumbnail,
  ])
  return { id, width, height }
}
async function storeImages(bytes, owner, comic) {
  const pictures = await prepareImages(bytes, comic)
  return transaction(async (db) => {
    await db.query('SELECT id FROM readers WHERE id=$1 FOR UPDATE', [owner])
    const quota = await one(
      db,
      "SELECT count(*)::int AS used FROM images WHERE owner=$1 AND uploaded_at>now()-interval '1 day'",
      [owner],
    )
    check(quota.used + pictures.length <= 60, '今日可上传的图片数量不足。', 429)
    const pages = []
    for (const pic of pictures) pages.push(await insertImage(db, owner, pic))
    return pages
  })
}
export async function publishedImage(db, work, id) {
  if (work.sample && isSampleArt(id)) return sampleFile(id)
  return (await one(db, 'SELECT data FROM images WHERE id=$1 AND owner=$2', [id, work.authorId]))?.data
}
export const mediaId = z.uuid()
export async function verifyAssets(db, body, userId) {
  const ids = [...new Set([body.map, body.cover, ...body.images.map((img) => img.id)].filter(Boolean))]
  if (!ids.length) return
  const { rows } = await db.query('SELECT id,width,height FROM images WHERE id=ANY($1) AND owner=$2', [
    ids,
    userId,
  ])
  check(rows.length === ids.length, '请先上传所选图片。', 400)
  for (const img of body.images) {
    const { width, height } = rows.find((p) => p.id === img.id)
    img.width = width || undefined
    img.height = height || undefined
  }
}
export async function cardPNG(v2, v3) {
  const avatar = await sharp({ create: { width: 512, height: 640, channels: 3, background: '#27384b' } })
    .composite([
      {
        input: Buffer.from(
          '<svg width="512" height="640"><path d="M72 465 L237 130 L318 364 L416 238 L515 465Z" fill="#cdddeb"/><circle cx="340" cy="170" r="50" fill="#9ab7cc"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer()
  const chunks = extract(avatar)
  chunks.splice(
    -1,
    0,
    ...[
      ['chara', v2],
      ['ccv3', v3],
    ].map(([key, value]) => text.encode(key, Buffer.from(JSON.stringify(value)).toString('base64'))),
  )
  return Buffer.from(encode(chunks)).toString('base64')
}
