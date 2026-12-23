import { createHash } from 'node:crypto'
import { z } from 'zod'
import { participant, login } from './auth.mjs'
import { pool, one, rows, check, transaction } from './database.mjs'
import { insertImage } from './media.mjs'
import { visualInput, visualMaterial } from './visualInputs.mjs'
import { sceneInput, sceneKey, sceneMaterial, previewBytes } from './sceneVisual.mjs'
import { armPrivateExpiry } from './privateRelay.mjs'
import { availableModels, visualLimits, visionAnswer, drawArt, compareArt } from './visualModels.mjs'
import sharp from 'sharp'

const columns = 'id,kind,state,draft,details,result,asset,created_at'
const controllers = new Map()
const field = (kind) => (kind === 'draw' ? 'drawings' : 'vision')
async function models(owner) {
  return availableModels(
    await one(pool, 'SELECT vision,drawings FROM trial_usage WHERE owner=$1 AND day=CURRENT_DATE', [owner]),
  )
}
async function reserve(db, owner, kind) {
  const counter = field(kind)
  const usage = await one(
    db,
    `INSERT INTO trial_usage(owner,${counter}) SELECT $1,1 WHERE $2>0
     ON CONFLICT(owner,day) DO UPDATE SET ${counter}=trial_usage.${counter}+1
     WHERE trial_usage.${counter}<$2 RETURNING day::text,${counter} AS used`,
    [owner, visualLimits[counter]],
  )
  check(usage, kind === 'draw' ? '今天的试画额度已用完，仍可手动配图。' : '今天的看图额度已用完。', 429)
  return usage
}
async function refund(db, owner, day, kind) {
  const counter = field(kind)
  await db.query(`UPDATE trial_usage SET ${counter}=${counter}-1 WHERE owner=$1 AND day=$2`, [owner, day])
}
// Questions share the image allowance, but never create a server-side manuscript or image job.
export async function askImage(owner, messages, input, signal) {
  const engine = availableModels().vision
  check(engine && engine.model === input.model, '看图模型已变更，请重新确认。', 409)
  const bytes = await previewBytes(input.picture)
  const { used, day } = await reserve(pool, owner, 'ask')
  try {
    const result = await visionAnswer(messages, bytes, 'ask', signal)
    return { ...result, remaining: visualLimits.vision - used }
  } catch (error) {
    await refund(pool, owner, day, 'ask')
    throw error
  }
}
async function release(db, job, message) {
  const failed = await one(
    db,
    `UPDATE visual_jobs SET state='failed',result=$2
    WHERE id=$1 AND state='running' RETURNING owner,day::text,${columns}`,
    [job.id, { message }],
  )
  if (failed) await refund(db, failed.owner, failed.day, job.kind)
  return (
    failed && {
      id: failed.id,
      kind: failed.kind,
      state: failed.state,
      details: failed.details,
      result: failed.result,
    }
  )
}
async function recover(owner) {
  const job = await one(
    pool,
    "SELECT id,kind FROM visual_jobs WHERE owner=$1 AND state='running' AND created_at<now()-interval '7 minutes'",
    [owner],
  )
  if (job) await transaction((db) => release(db, job, '任务中断，已退还本次额度。'))
}
async function start(req, services) {
  const owner = participant(req).id
  const input = (req.body?.scene != null ? sceneInput : visualInput).parse(req.body)
  const { id, draft, kind, reference, scene } = input
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex')
  const previous = async (db) => {
    const result = await one(db, `SELECT fingerprint,${columns} FROM visual_jobs WHERE id=$1 AND owner=$2`, [
      id,
      owner,
    ])
    if (result) {
      check(result.fingerprint === fingerprint, '请求编号已被另一份任务使用。', 409)
      delete result.fingerprint
    }
    return result
  }
  await recover(owner)
  const prior = await previous(pool)
  if (prior) return prior
  const config = availableModels()
  const engine = kind === 'draw' ? config.drawing : config.vision
  check(engine, '本社区尚未提供该模型能力。', 503)
  if (scene) check(engine.model === input.model, '模型已变更，请刷新后重新确认。', 409)
  if (kind === 'draw' && reference)
    check(config.drawing.reference, '当前试画模型只接受文字，请移除参考图。', 422)
  const { text, bytes, details, background, messages } = await (scene ? sceneMaterial : visualMaterial)(
    req,
    input,
    services,
  )
  let expires
  const duplicate = await transaction(async (db) => {
    await db.query('SELECT id FROM readers WHERE id=$1 FOR UPDATE', [owner])
    const saved = await previous(db)
    if (saved) return saved
    check(
      !(await one(db, "SELECT 1 FROM visual_jobs WHERE owner=$1 AND state='running'", [owner])),
      '上一份任务还在进行，请稍后查看。',
      409,
    )
    await reserve(db, owner, kind)
    if (scene) {
      const row = await one(
        db,
        `INSERT INTO visual_jobs(id,owner,scene,kind,state,fingerprint,details)
        VALUES($1,$2,$3,$4,'running',$5,$6) RETURNING created_at + interval '24 hours' AS expiry`,
        [id, owner, scene, kind, fingerprint, details],
      )
      expires = row.expiry
      return
    }
    const inserted = await one(
      db,
      `INSERT INTO visual_jobs(id,owner,draft,kind,state,fingerprint,details)
      SELECT $1,$2,id,$4,'running',$5,$6 FROM drafts WHERE id=$3 AND owner=$2 AND revision=$7 RETURNING id`,
      [id, owner, draft, kind, fingerprint, details, input.revision],
    )
    check(inserted, '草稿已变化，请核对原句。', 409)
  })
  if (duplicate) return duplicate
  const controller = new AbortController()
  const { signal } = controller
  if (scene) {
    armPrivateExpiry(expires)
    controllers.set(id, controller)
  }
  const startTime = Date.now()
  try {
    const { data, ...result } =
      kind === 'draw'
        ? await drawArt(
            { ...input, draft: draft || scene, chapter: input.chapter || scene, text },
            bytes,
            background,
            signal,
          )
        : kind === 'compare'
          ? await compareArt(text, bytes, background, input.instruction, signal)
          : await visionAnswer(messages, bytes, 'write', signal)
    if (kind === 'write')
      result.text = services.trialText(result.text, scene ? 'rewrite' : input.selection.mode, text)
    result.ms = Date.now() - startTime
    const saved = await one(
      pool,
      `UPDATE visual_jobs SET state='ready',data=$2,result=$3
      WHERE id=$1 AND state='running' RETURNING ${columns}`,
      [id, data, result],
    )
    check(saved, '原草稿已移除或本次任务已过期。', 409)
    return saved
  } catch (error) {
    if (signal.aborted) return { id, kind, state: 'dismissed' }
    if (error.severity) throw error
    const message = error.httpStatus ? error.message : '模型未能完成，草稿保持原样，已退还额度。'
    const failed = await transaction((db) => release(db, input, message))
    if (!failed) throw error
    return failed
  } finally {
    if (scene) controllers.delete(id)
  }
}
export function visualRoutes(router, services) {
  router.get('/visual/scene/:scene', async (req, res) => {
    const owner = login(req).id
    await recover(owner)
    const jobs = await rows(
      pool,
      `SELECT ${columns} FROM visual_jobs WHERE owner=$1 AND scene=$2
      AND created_at > now()-interval '24 hours' AND state<>'dismissed' ORDER BY created_at DESC`,
      [owner, sceneKey.parse(req.params.scene)],
    )
    res.json({ jobs, ...(await models(owner)) })
  })
  router.get('/visual/:draft', async (req, res) => {
    const owner = login(req).id
    await recover(owner)
    const jobs = await rows(
      pool,
      `SELECT ${columns} FROM visual_jobs WHERE owner=$1 AND draft=$2 AND state<>'dismissed' ORDER BY created_at DESC`,
      [owner, z.uuid().parse(req.params.draft)],
    )
    res.json({ jobs, ...(await models(owner)) })
  })
  router.post('/visual', async (req, res) => res.json(await start(req, services)))
  router.get('/visual/:id/image', async (req, res) => {
    const owner = login(req).id
    const pic = await one(
      pool,
      "SELECT coalesce(j.data,i.data) AS data FROM visual_jobs j LEFT JOIN images i ON i.id=j.asset WHERE j.owner=$1 AND j.id=$2 AND j.state='ready'",
      [owner, z.uuid().parse(req.params.id)],
    )
    check(pic?.data)
    res.json({ data: 'data:image/webp;base64,' + pic.data.toString('base64') })
  })
  router.post('/visual/:id/adopt', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const owner = participant(req).id
    const result = await transaction(async (db) => {
      const job = await one(
        db,
        "SELECT data,result,asset FROM visual_jobs WHERE owner=$1 AND id=$2 AND draft IS NOT NULL AND kind='draw' AND state='ready' FOR UPDATE",
        [owner, id],
      )
      check(job)
      const { width, height } = job.result
      if (job.asset) return { id: job.asset, width, height }
      const thumbnail = await sharp(job.data)
        .resize({ width: 720, height: 1000, fit: 'inside', withoutEnlargement: true })
        .webp()
        .toBuffer()
      const pic = await insertImage(db, owner, { data: job.data, width, height, thumbnail })
      await db.query('UPDATE visual_jobs SET data=null,asset=$2 WHERE id=$1', [id, pic.id])
      return pic
    })
    res.json(result)
  })
  router.post('/visual/:id/dismiss', async (req, res) => {
    const owner = login(req).id
    const id = z.uuid().parse(req.params.id)
    const stopped = await transaction(async (db) => {
      const job = await one(
        db,
        'SELECT id,scene,kind,state FROM visual_jobs WHERE owner=$1 AND id=$2 FOR UPDATE',
        [owner, id],
      )
      check(job)
      const running = job.state === 'running'
      if (running) {
        check(job.scene, '投稿任务尚未完成。', 409)
        await release(db, job, '已取消')
      }
      await db.query(
        "UPDATE visual_jobs SET state='dismissed',details='{}',result=null,data=null WHERE id=$1",
        [id],
      )
      return running
    })
    if (stopped) controllers.get(id)?.abort()
    res.json({ ok: true })
  })
}
