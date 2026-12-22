import { z } from 'zod'
import { check, one, rows, transaction } from './database.mjs'
import {
  pictures,
  proof,
  stage,
  readOriginal,
  reserve,
  upload,
  attach,
  download,
  thumbnail,
  collectOriginals,
} from './privatePictures.mjs'
import { login } from './auth.mjs'
import {
  createBox,
  clearBox,
  clearTransfer,
  clearOrphans,
  digestOf,
  storeTransfer,
  loadTransfer,
} from './privateFiles.mjs'

export const relayLimit = 100 * 1024 * 1024
const uuid = z.uuid().toLowerCase()
const side = z.enum(['desktop', 'phone'])
const nodeKey = z.string().min(1).max(180)
const chapter = z
  .strictObject({
    bookTitle: z.string().min(1).max(500),
    title: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[^\r\n]+$/),
    body: z
      .string()
      .max(500000)
      .refine((s) => !s.includes('\r')),
    pictures: pictures.optional(),
    units: z
      .array(
        z.strictObject({ id: nodeKey, nodes: z.array(z.tuple([nodeKey, z.int().nonnegative()])).min(1) }),
      )
      .max(50000),
  })
  .refine((row) => {
    const nodes = row.units.flatMap((unit) => unit.nodes)
    const end = nodes.reduce((len, [, n]) => len + n, 0)
    return (
      nodes.length > 0 &&
      end <= row.body.length &&
      !row.body.slice(end).trim() &&
      new Set(nodes.map(([id]) => id)).size === nodes.length &&
      new Set(row.units.map((unit) => unit.id)).size === row.units.length
    )
  })
const send = z.strictObject({
  id: uuid,
  chapter: uuid,
  side,
  base: uuid.nullable(),
  after: uuid.nullable(),
  open: z.boolean().optional(),
  payload: chapter,
})
const confirmation = z.strictObject({ id: uuid, side, pictures: proof })
const receipt =
  'id,chapter,sender AS side,base,preceding AS after,status,sent_at AS "sentAt",expires_at AS "expiresAt",bytes,cardinality(originals)>0 AS illustrated'

// Serialize only private transfers. No request waits for a mobile or desktop
// client while this lock is held. The two public write paths are independent.
function serialized(fn) {
  return transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('pinix.private-relay'))")
    return fn(db)
  })
}
let wake,
  scheduled = Infinity
export function armPrivateExpiry(when) {
  const at = +new Date(when)
  if (!when || at >= scheduled) return
  clearTimeout(wake)
  scheduled = at
  wake = setTimeout(
    () => {
      scheduled = Infinity
      startPrivateExpiry(false).catch(() => armPrivateExpiry(Date.now() + 60000))
    },
    Math.max(1, Math.min(2_147_000_000, at - Date.now())),
  )
  wake.unref()
}
async function expire(db) {
  const expired = await rows(
    db,
    `WITH RECURSIVE stale AS (
    SELECT binding,id,chapter,base FROM private_transfers WHERE status='pending' AND expires_at<=now()
    UNION
    SELECT t.binding,t.id,t.chapter,t.base FROM private_transfers t JOIN stale s
      ON t.binding=s.binding AND t.preceding=s.chapter AND s.base IS NULL WHERE t.status='pending'
  ) UPDATE private_transfers t SET status='expired',originals='{}' FROM stale s WHERE t.binding=s.binding AND t.id=s.id RETURNING t.binding,t.id`,
  )
  for (const item of expired) await clearTransfer(item)
  await collectOriginals(db)
}
export async function startPrivateExpiry(start = true) {
  const next = await serialized(async (db) => {
    await expire(db)
    await db.query(
      "DELETE FROM visual_jobs WHERE scene IS NOT NULL AND created_at <= now()-interval '24 hours'",
    )
    if (start) {
      await clearOrphans(db)
      await db.query(
        'DELETE FROM private_originals f USING private_relays b WHERE b.closed_at IS NOT NULL AND b.id=f.binding',
      )
      await db.query(
        'DELETE FROM private_transfers t USING private_relays b WHERE b.id=t.binding AND b.closed_at IS NOT NULL',
      )
    }
    return one(
      db,
      `SELECT least(
      (SELECT min(expires_at) FROM private_transfers WHERE status='pending'),
      (SELECT min(staged_until) FROM private_originals),
      (SELECT min(created_at) + interval '24 hours' FROM visual_jobs WHERE scene IS NOT NULL)
    ) AS at`,
    )
  })
  armPrivateExpiry(next.at)
}
async function usage(db, user) {
  const row = await one(
    db,
    `SELECT coalesce(sum(t.bytes),0) AS bytes FROM (
        SELECT binding,bytes FROM private_transfers WHERE status='pending'
        UNION ALL SELECT binding,bytes FROM private_originals
     ) t JOIN private_relays b ON t.binding=b.id WHERE b.owner=$1 AND b.closed_at IS NULL`,
    [user],
  )
  return Number(row.bytes)
}
async function list(db, user) {
  const bindings = await rows(
    db,
    'SELECT id,created_at AS "createdAt" FROM private_relays WHERE owner=$1 AND closed_at IS NULL ORDER BY created_at DESC',
    [user],
  )
  const byId = new Map(bindings.map((box) => [box.id, (box.changes = [])]))
  const events = await rows(
    db,
    'SELECT binding,' + receipt + ' FROM private_transfers WHERE binding=ANY($1::uuid[]) ORDER BY seq',
    [[...byId.keys()]],
  )
  for (const { binding, ...event } of events) byId.get(binding).push(event)
  return { owner: user, limit: relayLimit, used: await usage(db, user), bindings }
}
async function ownerBox(db, user, id) {
  const box = await one(db, 'SELECT id,closed_at FROM private_relays WHERE id=$1 AND owner=$2', [id, user])
  check(box)
  check(!box.closed_at, '这本书已关闭接力。', 410)
  return box
}
async function openBox(db, user, binding, { open, side }) {
  if (
    open &&
    side === 'desktop' &&
    (await one(
      db,
      'INSERT INTO private_relays (id,owner) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
      [binding, user],
    ))
  ) {
    return true
  }
  await ownerBox(db, user, binding)
  return false
}
async function deliver(db, user, binding, input) {
  const { id, side, open, chapter, base, after } = input
  const bytes = Buffer.from(JSON.stringify(input.payload))
  const digest = digestOf(bytes)
  const created = await openBox(db, user, binding, input)
  const prior = await one(
    db,
    'SELECT ' + receipt + ',digest FROM private_transfers WHERE binding=$1 AND id=$2',
    [binding, id],
  )
  if (prior) {
    check(
      prior.digest === digest &&
        prior.side === side &&
        prior.chapter === chapter &&
        prior.base === base &&
        prior.after === after,
      '同一变更编号已用于其他内容。',
      409,
    )
    check(prior.status !== 'expired', '这次接力已过期，请重新选择要发送的章节。', 410)
    delete prior.digest
    return prior
  }
  const history = await rows(
    db,
    'SELECT ' + receipt + " FROM private_transfers WHERE binding=$1 AND status!='expired' ORDER BY seq",
    [binding],
  )
  const pending = history.filter((r) => r.status === 'pending')
  check(!pending.some((r) => r.side !== side || r.chapter === chapter), '请先处理待接收的章节。', 409)
  const previous = history.findLast((r) => r.chapter === chapter)
  if (previous) {
    check(!open && base === previous.id && !after, '共同版本已改变，请重新对照。', 409)
  } else {
    const tail = history.findLast((r) => !r.base)
    check(
      !base && (tail ? !open && after === tail.chapter : open && side === 'desktop' && !after),
      '接力章序已改变，请先核对目录。',
      409,
    )
  }
  check((await usage(db, user)) + bytes.length <= relayLimit, '私稿空间已满，请先接收或清理待传章节。', 413)
  const hashes = await attach(db, binding, input.payload)
  const item = await one(
    db,
    'INSERT INTO private_transfers (binding,id,chapter,sender,base,preceding,digest,bytes,originals) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ' +
      receipt,
    [binding, id, chapter, side, base, after, digest, bytes.length, hashes],
  )
  if (created) await createBox(binding)
  try {
    await storeTransfer(binding, id, bytes)
  } catch (e) {
    if (created) await clearBox(binding)
    else if (e.code !== 'EEXIST') await clearTransfer({ binding, id })
    throw e
  }
  armPrivateExpiry(item.expiresAt)
  return item
}
async function acknowledge(db, binding, { id, side, pictures }) {
  const event = await one(
    db,
    'SELECT seq,originals,' + receipt + ' FROM private_transfers WHERE binding=$1 AND id=$2',
    [binding, id],
  )
  check(event && event.side !== side, '只有接收端能确认这次接力。', 409)
  check(event.status !== 'expired', '待收章节已经过期。', 410)
  const { originals } = event
  delete event.originals
  if (event.status === 'received') return event
  check(originals.join() === (pictures || []).sort().join(), '请在新版接力中核对原图和位置。', 409)
  const first = await one(
    db,
    "SELECT id FROM private_transfers WHERE binding=$1 AND status='pending' ORDER BY seq LIMIT 1",
    [binding],
  )
  check(first?.id === event.id, '请先处理上一章。', 409)
  return one(
    db,
    "UPDATE private_transfers SET status='received',originals='{}' WHERE binding=$1 AND id=$2 RETURNING " +
      receipt,
    [binding, id],
  )
}

export function privateRoutes(router) {
  const route = (fn, afterCommit) => async (req, res) => {
    const { id } = login(req)
    check(!req.temporary, '临时阅读不支持接力。', 403)
    const binding = req.params.binding && uuid.parse(req.params.binding)
    await serialized(expire)
    const result = await serialized((db) => fn(db, id, binding, req))
    if (afterCommit) await afterCommit(binding, result)
    if (Buffer.isBuffer(result)) {
      const bytes = req.query.preview === '1' ? await thumbnail(result) : result
      return res.type('application/octet-stream').send(bytes)
    }
    res.json(result)
  }
  router.get('/private', route(list))
  const owned = (fn) =>
    route(async (db, user, id, req) => {
      await ownerBox(db, user, id)
      return fn(db, id, req)
    })
  router.post(
    '/private/:binding/stage',
    route(async (db, user, id, req) => {
      const input = stage.parse(req.body)
      const available = relayLimit - (await usage(db, user))
      const created = await openBox(db, user, id, input)
      const result = await reserve(db, id, input, available)
      if (created) await createBox(id)
      armPrivateExpiry(result.until)
      return { missing: result.missing }
    }),
  )
  router.post('/private/:binding/original/:hash', readOriginal, owned(upload))
  router.get(
    '/private/:binding/original/:change/:hash',
    owned((db, id, req) => download(db, id, req.params)),
  )
  router.post(
    '/private/:binding/send',
    route((db, user, id, req) => deliver(db, user, id, send.parse(req.body))),
  )
  router.get(
    '/private/:binding/content/:change',
    route(async (db, user, id, req) => {
      await ownerBox(db, user, id)
      const row = await one(
        db,
        'SELECT binding,id,digest,bytes,status,originals FROM private_transfers WHERE binding=$1 AND id=$2',
        [id, uuid.parse(req.params.change)],
      )
      check(row)
      check(row.status === 'pending', '此稿已经接收或过期。', 410)
      check(!row.originals.length || req.query.pictures === '1', '来稿包含私密图片，请先更新接力。', 409)
      return loadTransfer(row)
    }),
  )
  router.post(
    '/private/:binding/accept',
    route(
      async (db, user, id, req) => {
        await ownerBox(db, user, id)
        return acknowledge(db, id, confirmation.parse(req.body))
      },
      async (binding, item) => {
        await clearTransfer({ binding, id: item.id })
        await serialized(collectOriginals)
      },
    ),
  )
  router.post(
    '/private/:binding/close',
    route(
      async (db, user, id) => {
        // Commit revocation before cleaning the spool. Closing a still-in-flight first send
        // also creates a tombstone, so the old request can never reopen the binding.
        const closed = await one(
          db,
          `INSERT INTO private_relays (id,owner,closed_at) VALUES ($1,$2,now())
      ON CONFLICT (id) DO UPDATE SET closed_at=coalesce(private_relays.closed_at,now())
      WHERE private_relays.owner=excluded.owner RETURNING id`,
          [id, user],
        )
        check(closed)
        return { id, cleared: true }
      },
      async (id) => {
        await clearBox(id)
        await serialized(async (db) => {
          await db.query('DELETE FROM private_originals WHERE binding=$1', [id])
          await db.query('DELETE FROM private_transfers WHERE binding=$1', [id])
        })
      },
    ),
  )
}
