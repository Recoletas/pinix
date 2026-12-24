import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { check, transaction, one, rows, pool } from './database.mjs'
import { login } from './auth.mjs'
import { allComments, catalog } from './catalog.mjs'
import { key, canonicalTag } from './publish.mjs'
import { kinds, readKey } from '../content.mjs'
import { recordTaste } from '../readingTaste.mjs'

const issue = z.strictObject({ id: key, comment: key.optional(), reason: z.string().trim().min(1).max(500) })
async function report(req) {
  const { id: reporter } = login(req)
  const { id, comment, reason } = issue.parse(req.body)
  const view = await catalog(pool, req)
  let item = view.get(id),
    target = item.authorId
  if (comment) {
    const msg = await one(pool, allComments + ' WHERE c.id=$1 AND NOT c.hidden', [comment])
    check(msg)
    item = view.get(id, msg.edition)
    check(!view.blocked('author', msg.authorId))
    target = msg.authorId
  }
  check(target !== reporter, '不能举报自己的内容。', 422)
  const caseId = randomUUID()
  await pool.query('INSERT INTO cases(id,reporter,target,work_id,comment,reason) VALUES($1,$2,$3,$4,$5,$6)', [
    caseId,
    reporter,
    target,
    id,
    comment,
    reason,
  ])
  return { id: caseId }
}
async function appeal(req) {
  const { id: target } = login(req)
  const { id, reason } = issue.parse(req.body)
  const { rowCount } = await pool.query(
    "UPDATE cases SET appeal=$1 WHERE id=$2 AND target=$3 AND decision IN ('hide','mute') AND appeal IS NULL",
    [reason, id, target],
  )
  check(rowCount, '这项处理无法重复申诉。', 409)
  return { ok: true }
}
function moderator(req) {
  const user = login(req)
  check(user.moderator, '仅审核员可用。', 403)
  return user.id
}
async function review(req) {
  const actor = moderator(req)
  const { id, decision } = z
    .strictObject({ id: key, decision: z.enum(['hide', 'mute', 'dismiss', 'restore', 'uphold']) })
    .parse(req.body)
  return transaction(async (db) => {
    const task = await one(db, 'SELECT * FROM cases WHERE id=$1 FOR UPDATE', [id])
    check(task && task.target !== actor && task.reporter !== actor, '无法审核自己参与的事项。', 403)
    const appeal = ['restore', 'uphold'].includes(decision)
    check(
      appeal ? task.appeal && ['hide', 'mute'].includes(task.decision) : task.decision === 'open',
      '审核状态已变化。',
      409,
    )
    const outcome = decision === 'uphold' ? 'upheld_' + task.decision : decision
    await db.query('UPDATE cases SET decision=$1,judge=$2 WHERE id=$3', [outcome, actor, id])
    if (!['dismiss', 'uphold'].includes(decision)) {
      const hidden = decision !== 'restore'
      if (task.comment) {
        await db.query(
          "UPDATE comments SET hidden=$1 OR EXISTS(SELECT 1 FROM cases WHERE comment=$2 AND decision IN ('hide','mute','upheld_hide','upheld_mute')) WHERE id=$2",
          [hidden, task.comment],
        )
      } else {
        await db.query(
          "UPDATE works SET hidden=$1 OR EXISTS(SELECT 1 FROM cases WHERE work_id=$2 AND comment IS NULL AND decision IN ('hide','mute','upheld_hide','upheld_mute')) WHERE id=$2",
          [hidden, task.work_id],
        )
      }
      if (decision === 'mute' || task.decision === 'mute') {
        await db.query(
          "UPDATE readers SET muted=EXISTS(SELECT 1 FROM cases WHERE target=$1 AND decision IN ('mute','upheld_mute')) WHERE id=$1",
          [task.target],
        )
      }
    }
    for (const id of [task.target, task.reporter])
      await db.query("INSERT INTO messages(recipient,actor,kind) VALUES($1,$2,'review')", [id, actor])
    return { ok: true }
  })
}
const topic = z.string().trim().min(1).max(32)
const tags = z
  .array(topic)
  .max(50)
  .transform((input) => [...new Set(input.map(canonicalTag).filter(Boolean))])
const search = z.object({
  text: z.string().max(300),
  filter: z.object({
    kind: z.string(),
    world: z.string(),
    author: z.string(),
    tags: z.string(),
    except: z.string(),
    person: z.string(),
    minimum: z.union([z.number(), z.string()]),
    complete: z.boolean(),
    human: z.boolean(),
  }),
})
const preferences = z
  .strictObject({
    paused: z.boolean(),
    shareReading: z.boolean(),
    sync: z.boolean(),
    hideGenerated: z.boolean(),
    searches: z.array(search).max(8),
    reading: z.strictObject({ tags, kind: z.enum([...Object.keys(kinds), '']) }),
    creating: z.strictObject({ style: z.string().max(500), pov: z.string().max(50) }),
    worlds: z.record(key, tags),
    forget: topic,
    taste: z.strictObject({ id: key, version: key, choice: z.enum(['read', 'more', 'less', 'undo']) }),
    clear: z.boolean(),
    eraseHistory: z.boolean(),
  })
  .partial()
async function update(req) {
  const { id } = login(req)
  const { forget, clear, eraseHistory, taste, ...changes } = preferences.parse(req.body)
  return transaction(async (db) => {
    const { preferences: p } = await one(db, 'SELECT preferences FROM readers WHERE id=$1 FOR UPDATE', [id])
    if (taste) {
      check(!req.temporary && (!p.paused || taste.choice === 'undo'), '推荐学习已暂停。', 409)
      const view = await catalog(db, req)
      const work = view.get(taste.id)
      check(work.version === taste.version, '作品已更新，请刷新后再选。', 409)
      if (taste.choice === 'read')
        check(work.chapters.some((chapter) => view.progress[readKey(work, chapter.id)]), '尚无阅读进度。', 409)
      p.trail = recordTaste(p.trail, taste.version, taste.choice)
    }
    if (forget && p.learned) delete p.learned[forget]
    if (clear) {
      p.trail = []
      p.learned = {}
      await db.query('DELETE FROM observations WHERE reader=$1', [id])
    }
    if (changes.shareReading === false)
      await db.query(
        'UPDATE observations SET reading_sample=NULL WHERE reader=$1 AND reading_sample IS NOT NULL',
        [id],
      )
    if (eraseHistory) {
      await db.query('DELETE FROM progress WHERE viewer=$1', [id])
      await db.query('DELETE FROM reading_positions WHERE viewer=$1', [id])
      p.trail = (p.trail || []).filter((e) => e.choice !== 'read')
      p.readingReset = (p.readingReset || 0) + 1
    }
    Object.assign(p, changes)
    check(JSON.stringify(p).length <= 64000, '保存的偏好过多，请清理后重试。', 422)
    await db.query('UPDATE readers SET preferences=$1 WHERE id=$2', [p, id])
    return { ok: true }
  })
}
export function governanceRoutes(router) {
  for (const [path, run] of [
    ['/report', report],
    ['/review', review],
    ['/appeal', appeal],
    ['/preferences', update],
  ]) {
    router.post(path, async (req, res) => res.json(await run(req)))
  }
  router.get('/desktop-preferences', async (req, res) => {
    const { preferences: p } = login(req)
    check(p.sync, '尚未允许桌面端读取创作偏好。', 403)
    res.json({ creating: p.creating || { style: '', pov: '' } })
  })
  router.get('/moderation', async (req, res) => {
    const actor = moderator(req)
    const tasks = await rows(
      pool,
      `SELECT k.id,k.reason,k.decision,k.appeal,k.comment,k.work_id AS work,m.body,r.name,e.payload->>'title' AS title
    FROM cases k JOIN readers r ON r.id=k.target LEFT JOIN comments m ON m.id=k.comment
    JOIN works w ON w.id=k.work_id JOIN editions e ON e.id=w.current_version WHERE k.reporter<>$1 AND k.target<>$1 AND
    (k.decision='open' OR (k.decision IN ('hide','mute') AND k.appeal IS NOT NULL)) ORDER BY k.created_at`,
      [actor],
    )
    const metrics = await one(
      pool,
      `WITH activity AS (
      SELECT o.* FROM observations o JOIN readers r ON r.id=o.reader WHERE NOT r.sample
    ), visits AS (
      SELECT reader,min(created_at) AS first_visit,max(created_at) AS last_visit FROM activity GROUP BY reader
    )
    SELECT
      (SELECT count(*)::int FROM readers WHERE NOT sample) AS readers,
      (SELECT count(*)::int FROM works w JOIN readers r ON w.owner=r.id JOIN editions e ON w.current_version=e.id
         WHERE NOT r.sample AND NOT w.hidden AND w.withdrawn_at IS NULL AND w.id<>w.world_id
         AND e.payload->>'kind' NOT IN ('recommendation','discussion','prompt')) AS creations,
      count(*) FILTER (WHERE event IN ('read','reread'))::int AS reads,
      count(*) FILTER (WHERE event='comment')::int AS discussions,
      (SELECT count(*)::int FROM visits WHERE last_visit-first_visit>=interval '24 hours') AS returning,
      count(reading_sample)::int AS samples,
      round(avg((reading_sample->>'foreground')::int))::int AS seconds,
      sum((reading_sample->>'backtracks')::int)::int AS backtracks,
      sum((reading_sample->>'discussions')::int)::int AS opened
     FROM activity`,
    )
    res.json({ tasks, metrics })
  })
}
