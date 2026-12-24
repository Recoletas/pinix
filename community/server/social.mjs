import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { isTopic, splitParagraphs } from '../content.mjs'
import { check, pool, one, transaction, publicText, rows } from './database.mjs'
import { login, participant } from './auth.mjs'
import { allComments, catalog, passage } from './catalog.mjs'
import { key, canonicalTag, registerCircles } from './publish.mjs'
import { fandomName } from '../fandoms.mjs'

const label = z.string().trim().min(1).max(60)
const short = z.string().trim().min(1).max(3000)
const action = z.strictObject({
  type: z.enum(['fandom', 'work', 'world', 'tag', 'author', 'list', 'character', 'entity', 'like', 'save']),
  id: z.string().min(1).max(260),
  active: z.boolean(),
})
async function notify(db, recipient, actor, kind, edition = null, comment = null) {
  if (recipient === actor) return
  await db.query('INSERT INTO messages(recipient,actor,kind,edition,comment) VALUES($1,$2,$3,$4,$5)', [
    recipient,
    actor,
    kind,
    edition,
    comment,
  ])
}
function labelMatches(view, type, id) {
  const root = view.heads.get(id)
  if (type === 'world') return root?.world === id && view.allowed(root)
  if (type === 'work') return view.allowed(root)
  if (type === 'entity')
    return [...view.heads.values()].some(
      (row) => view.allowed(row) && view.discovery(row).entities.some((e) => e.id === id),
    )
  if (type === 'fandom') return !view.blocked('fandom', id)
  if (type === 'tag') return id.length <= 32 && canonicalTag(id) === id
  if (type === 'character') {
    const [world, person] = id.split(':')
    const book = view.get(world)
    return (
      book.world === world && view.archive(book).objects.some((o) => o.kind === 'person' && o.id === person)
    )
  }
  return false
}
async function relate(req) {
  const { id: owner } = login(req)
  const { type, id: requested, active } = action.parse(req.body)
  const reaction = req.path === '/react',
    verb = reaction ? type : req.path.slice(1),
    kind = reaction ? 'work' : type
  const legal = {
    react: ['like', 'save'],
    follow: ['fandom', 'author', 'tag', 'world', 'character', 'list', 'entity'],
    block: ['fandom', 'author', 'tag', 'work', 'world', 'entity'],
  }
  check(legal[req.path.slice(1)].includes(type) && owner !== requested, '操作类型不正确。', 422)
  if (active && verb !== 'block') participant(req)
  return transaction(async (db) => {
    const view = await catalog(db, req)
    let id = requested
    if (kind === 'fandom') {
      const name = fandomName(id)
      check(name, '请输入有效的原作名。', 422)
      if (active) publicText(name)
      id = (await registerCircles(db, [name]))[0]
    }
    let recipient
    if (active) {
      if (type === 'author') {
        recipient = await one(db, 'SELECT id FROM readers WHERE id=$1', [id])
        check(recipient && !view.blocked('author', id))
      } else if (type === 'list') {
        recipient = await one(db, 'SELECT owner AS id FROM collections WHERE id=$1', [id])
        check(recipient && !view.blocked('author', recipient.id))
      } else check(labelMatches(view, kind, id))
    }
    const params = [owner, verb, kind, id]
    const { rowCount } = await db.query(
      active
        ? 'INSERT INTO relations(owner,verb,kind,target) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING'
        : 'DELETE FROM relations WHERE owner=$1 AND verb=$2 AND kind=$3 AND target=$4',
      params,
    )
    if (!rowCount) return { ok: true }
    if (verb === 'follow' && active && recipient) await notify(db, recipient.id, owner, 'follow')
    if (verb === 'block' && active)
      await db.query("DELETE FROM relations WHERE owner=$1 AND verb='follow' AND kind=$2 AND target=$3", [
        owner,
        kind,
        id,
      ])
    if (reaction) {
      const row = view.heads.get(id)
      if (row && active && verb === 'like') await notify(db, row.authorId, owner, 'like', row.version)
      if (row && !req.temporary) {
        const { preferences } = await one(db, 'SELECT preferences FROM readers WHERE id=$1 FOR UPDATE', [
          owner,
        ])
        if (!preferences.paused) {
          const learned = new Map(Object.entries(preferences.learned || {}))
          for (const tag of view.discovery(row).tags) {
            const value = (learned.get(tag) || 0) + (active ? 1 : -1)
            if (value > 0) learned.set(tag, value)
            else learned.delete(tag)
          }
          await db.query(
            "UPDATE readers SET preferences=jsonb_set(preferences,'{learned}',$2::jsonb) WHERE id=$1",
            [owner, JSON.stringify(Object.fromEntries(learned))],
          )
        }
      }
    }
    return { ok: true }
  })
}
const newComment = z.strictObject({
  id: key,
  version: key,
  chapter: key,
  paragraph: z.int().nonnegative().nullable(),
  text: short,
  reply: key.nullable(),
  quote: z.boolean(),
  spoilerAt: key.or(z.literal('')),
})
async function comment(req) {
  const { id: owner } = participant(req)
  const input = newComment.parse(req.body)
  const { version, chapter, paragraph, reply, quote, text, spoilerAt } = input
  publicText(text)
  return transaction(async (db) => {
    const view = await catalog(db, req)
    const work = view.get(input.id, version)
    const body = await passage(db, work, chapter)
    check(paragraph === null ? !quote : paragraph < splitParagraphs(body).length, '未找到引用段落。', 422)
    check(!spoilerAt || work.chapters.some((ch) => ch.id === spoilerAt), '请重新选择剧透章节。', 422)
    let parent
    if (reply) {
      const roots = view.comments(
        await rows(db, allComments + ' WHERE c.id=$1 AND c.edition=$2 AND c.chapter=$3', [
          reply,
          version,
          chapter,
        ]),
      )
      parent = roots.get(reply)
      check(
        parent && !parent.folded && !parent.reply && parent.paragraph === paragraph,
        '原评论已经不可用。',
        409,
      )
    }
    const id = randomUUID()
    await db.query(
      'INSERT INTO comments(id,owner,edition,chapter,paragraph,reply,quote,body,spoiler_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [id, owner, version, chapter, paragraph, reply, quote, text, spoilerAt],
    )
    const receivers = new Map([[work.authorId, 'comment']])
    const names = [...text.matchAll(/@([\p{L}\p{N}_.·-]{1,30})/gu)].slice(0, 10).map((m) => m[1])
    if (names.length) {
      for (const person of await rows(db, 'SELECT id FROM readers WHERE name=ANY($1)', [names]))
        receivers.set(person.id, 'mention')
    }
    if (parent) receivers.set(parent.authorId, 'reply')
    for (const [person, event] of receivers)
      if (!view.blocked('author', person)) await notify(db, person, owner, event, version, id)
    if (!req.temporary && !req.user.preferences.paused)
      await db.query("INSERT INTO observations(reader,event,subject) VALUES($1,'comment',$2)", [
        owner,
        work.id,
      ])
    return { id }
  })
}
async function list(req) {
  const user = participant(req)
  const { id, work, title, remove } = z
    .strictObject({
      id: key.optional(),
      title: z.string().trim().max(60).optional(),
      work: key,
      remove: z.boolean().default(false),
    })
    .parse(req.body)
  return transaction(async (db) => {
    const view = await catalog(db, req)
    const item = view.get(work)
    if (!id) {
      publicText(label.parse(title))
      const generated = randomUUID()
      await db.query('INSERT INTO collections(id,owner,title,items) VALUES($1,$2,$3,$4)', [
        generated,
        user.id,
        title,
        [work],
      ])
      return { id: generated }
    }
    const found = await one(db, 'SELECT * FROM collections WHERE id=$1 AND owner=$2 FOR UPDATE', [
      id,
      user.id,
    ])
    check(found)
    const ids = new Set(found.items)
    if (remove) ids.delete(work)
    else if (!ids.has(work)) {
      ids.add(work)
      await db.query(
        "INSERT INTO messages(recipient,actor,kind,edition) SELECT owner,$1,'collection',$2 FROM relations WHERE verb='follow' AND kind='list' AND target=$3 AND owner<>$1",
        [user.id, item.version, id],
      )
    }
    await db.query('UPDATE collections SET items=$1 WHERE id=$2', [[...ids], id])
    return { id }
  })
}
async function feature(req) {
  const user = participant(req)
  const { id, version, active } = z
    .strictObject({ id: key, version: key, active: z.boolean() })
    .parse(req.body)
  return transaction(async (db) => {
    const view = await catalog(db, req)
    const row = view.get(id)
    check(row.world !== id && view.get(row.world).authorId === user.id, '仅原作者可选入世界精选。', 403)
    check(row.version === version, '作品已有修订，请先读新版。', 409)
    const changed = await db.query(
      'UPDATE works SET featured=$1 WHERE id=$2 AND current_version=$3 AND withdrawn_at IS NULL RETURNING id',
      [active, id, version],
    )
    check(changed.rowCount, '作品已有修订，请先读新版。', 409)
    if (active && !row.featured) await notify(db, row.authorId, user.id, 'feature', row.version)
    return { ok: true }
  })
}
async function withdrawTopic(req) {
  const user = login(req)
  const { id, version } = z.strictObject({ id: key, version: key }).parse(req.body)
  return transaction(async (db) => {
    const row = (await catalog(db, req)).get(id)
    check(row.authorId === user.id && isTopic(row) && row.world !== id, '仅发帖人可以撤回讨论。', 403)
    const changed = await db.query(
      'UPDATE works SET withdrawn_at=now(),featured=false WHERE id=$1 AND current_version=$2 AND owner=$3 AND withdrawn_at IS NULL',
      [id, version, user.id],
    )
    check(changed.rowCount, '讨论已有更新，请先打开最新版本。', 409)
    return { ok: true }
  })
}
async function hide(req) {
  const user = login(req)
  const { id } = z.object({ id: key }).parse(req.body)
  const { rowCount } = await pool.query(
    'UPDATE comments c SET hidden=true FROM editions e JOIN works w ON w.id=e.work_id WHERE c.id=$1 AND c.edition=e.id AND (w.owner=$2 OR c.owner=$2 OR $3)',
    [id, user.id, user.moderator],
  )
  check(rowCount, '没有管理这条评论的权限。', 403)
  return { ok: true }
}
export function socialRoutes(router) {
  for (const [path, run] of [
    [['/react', '/follow', '/block'], relate],
    ['/comments', comment],
    ['/comments/hide', hide],
    ['/lists', list],
    ['/feature', feature],
    ['/topics/withdraw', withdrawTopic],
  ]) {
    router.post(path, async (req, res) => res.json(await run(req)))
  }
}
