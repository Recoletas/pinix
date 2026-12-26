import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { excerptFrom, splitParagraphs, hasPlate, RIGHTS } from '@pinax/core/contracts/communityPublication'
import { alignPictures } from '@pinax/core/contracts/communityPictures'
import { kinds, authorship, modes, roles, openingAvailable } from '../content.mjs'
import { fandomName, fandomList, fandomKey, isCircleRoot } from '../fandoms.mjs'
import { participant } from './auth.mjs'
import { catalog, passage } from './catalog.mjs'
import { transaction, check, publicText, one } from './database.mjs'
import { mediaId, verifyAssets } from './media.mjs'
import { bindEdition, connections } from './discovery.mjs'
import { isCentral } from '../discovery.mjs'
import { canonicalTag, tagNames } from '../../shared/publicConnections.js'
export { canonicalTag }
import { countWritingText } from '../../shared/writingTextMetrics.js'

export const key = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}$/u)
  .refine((v) => !Object.hasOwn(Object.prototype, v))
const optional = key.or(z.literal('')).default('')
const text = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !v.includes('\0'))
const label = text(100)
const aliasList = z.array(label).max(20)
const chapter = z.strictObject({
  id: key,
  title: text(250),
  body: z
    .string()
    .max(500000)
    .refine((v) => !v.includes('\0')),
})
const ids = z.array(key).max(100)
const object = z.strictObject({
  id: key,
  kind: z.enum(Object.keys(roles)),
  name: label,
  text: z.string().max(30000),
  visual: z.string().trim().max(600).default(''),
  at: optional,
  aliases: aliasList.default([]),
  related: ids.default([]),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  pinFact: optional,
  reveals: z
    .array(
      z.strictObject({
        at: key,
        name: label.optional(),
        text: text(30000).optional(),
        aliases: aliasList.optional(),
      }),
    )
    .max(100)
    .default([]),
})
const fact = z.strictObject({
  id: key,
  subject: key,
  object: optional,
  text: text(4000),
  at: optional,
  knownBy: ids.default([]),
})
const hash = z.string().regex(/^[a-f0-9]{64}$/u)
const image = z.strictObject({
  placement: key.optional(),
  width: z.int().positive().optional(),
  height: z.int().positive().optional(),
  links: z.array(key).max(8).default([]),
  conceal: z.boolean().default(false),
  reference: z.boolean().default(false),
  anchor: z
    .strictObject({
      quote: text(192),
      hash,
      before: hash,
      next: hash,
      sequence: hash.optional(),
    })
    .optional(),
  id: mediaId,
  at: optional,
  caption: z.string().trim().max(300).default(''),
  chapter: optional,
  after: z.int().min(0).optional(),
})
const asset = mediaId.or(z.literal('')).default('')
const origin = z.strictObject({
  id: key,
  version: key,
  chapter: optional,
  paragraph: z.int().nonnegative().nullable().default(null),
  quote: z.string().max(500000).optional(),
  placement: key.optional(),
})
export const submission = z.strictObject({
  id: key.optional(),
  expected: key.optional(),
  world: optional,
  from: origin.optional(),
  title: text(160),
  kind: z.enum(Object.keys(kinds)),
  mode: z.enum(Object.keys(modes)).default('free'),
  complete: z.boolean().default(true),
  excerpt: z.string().trim().max(600).default(''),
  ai: z.enum(Object.keys(authorship)),
  tags: z.array(text(32)).max(20).default([]),
  tagAt: z.record(text(32), key).optional(),
  connections: connections.optional(),
  fandoms: z
    .array(text(64).refine((s) => Boolean(fandomName(s))))
    .max(8)
    .optional(),
  characters: ids.default([]),
  related: ids.default([]),
  at: optional,
  diff: z.array(text(1500)).max(25).default([]),
  allowAdoption: z.boolean().default(false),
  style: z.string().trim().max(500).default(''),
  recommend: optional,
  chapters: z.array(chapter).min(1).max(1000),
  objects: z.array(object).max(1000).default([]),
  facts: z.array(fact).max(3000).default([]),
  policy: z.strictObject(Object.fromEntries(RIGHTS.map((k) => [k, z.boolean()]))),
  cover: asset,
  images: z.array(image).max(40).default([]),
  map: asset,
  mapAt: optional,
  opening: z.strictObject({ mode: z.enum(['地图','关系','纪事','画页']), focus: key, at: optional }).optional(),
  draft: z.uuid().optional(),
  revision: z.int().positive().optional(),
  credit: z.string().trim().max(250).default(''),
})
const unique = (values) => [...new Set(values)]
function valid(ok, message) {
  check(ok, message, 422)
}
function indexIds(items) {
  const set = new Set(items.map((x) => x.id))
  valid(set.size === items.length, '条目或章节编号重复。')
  return set
}
function validateArchive(body) {
  const chapters = indexIds(body.chapters)
  for (const part of body.chapters) {
    if (!part.body.trim()) {
      valid(hasPlate(body, part), '请填写正文，或为每张空白图页上传可见的插画。')
      part.body = ''
    }
  }
  const objects = indexIds(body.objects),
    facts = indexIds(body.facts)
  const at = (id) => valid(!id || chapters.has(id), '揭示章节没有包含在这次发布中。')
  at(body.mapAt)
  for (const item of body.objects) {
    at(item.at)
    for (const change of item.reveals) at(change.at)
    valid(
      item.related.every((id) => objects.has(id)),
      '档案关联了未公开条目。',
    )
    valid(
      (item.x == null && item.y == null) || (item.kind === 'place' && item.x != null && item.y != null),
      '地图坐标不完整。',
    )
    valid(!item.pinFact || facts.has(item.pinFact), '地点缺少对应的揭示事实。')
  }
  for (const item of body.facts) {
    at(item.at)
    valid(
      objects.has(item.subject) &&
        (!item.object || objects.has(item.object)) &&
        item.knownBy.every((id) => objects.has(id)),
      '事实关联了未公开的档案。',
    )
  }
  const placements = new Set()
  for (const img of body.images) {
    img.placement ||= randomUUID()
    valid(!placements.has(img.placement), '每一处插图需要独立的位置。')
    placements.add(img.placement)
    img.links = unique(img.links)
    valid(!img.conceal || img.links.length, '请先选择画面中的档案。')
    valid(!img.anchor || img.after != null, '请确认插图的原句。')
  }
  if (body.images.length) {
    try {
      body.images = alignPictures(
        body.images,
        new Map(body.chapters.map((c) => [c.id, splitParagraphs(c.body)])),
      )
    } catch (error) {
      valid(false, error.message)
    }
  }
}
export async function anchorFor(db, source, from, view) {
  const p = {
    id: source.id,
    version: source.version,
    chapter: from.chapter || '',
    paragraph: from.paragraph ?? null,
  }
  if (!p.chapter) {
    valid(p.paragraph === null && !from.placement, '请先选择分支章节。')
    return p
  }
  if (from.placement) {
    const pic = view.pictures(source, p.chapter).find((img) => img.placement === from.placement)
    valid(pic && (pic.after ?? null) === p.paragraph, '插图与所选章节或段落不符。')
    p.placement = pic.placement
    if (p.paragraph == null) {
      valid(!from.quote, '章首插图没有关联段落。')
      return p
    }
  }
  const lines = splitParagraphs(await passage(db, source, p.chapter))
  if (!lines.length && p.paragraph === null && hasPlate(source, { id: p.chapter })) return p
  const quote = lines[p.paragraph]
  valid(quote && quote === from.quote, '分支原句与指定版本不符。')
  return {
    ...p,
    anchor: {
      block_id: p.chapter + '-' + p.paragraph,
      excerpt_hash: createHash('sha256').update(quote).digest('hex'),
    },
  }
}
export async function persist(db, item, body) {
  const { id, owner, world, version, baseVersion, existing, date } = item
  const { chapters, ...rest } = body
  if (existing) {
    const updated = await db.query(
      'UPDATE works SET current_version=$1,featured=false WHERE id=$2 AND current_version=$3 AND owner=$4 AND withdrawn_at IS NULL',
      [version, id, existing, owner],
    )
    check(updated.rowCount === 1, '版本已更新，请重新加载。', 409)
  } else {
    await db.query('INSERT INTO works(id,owner,world_id,current_version) VALUES($1,$2,$3,$4)', [
      id,
      owner,
      world,
      version,
    ])
  }
  const payload = {
    ...rest,
    words: chapters.reduce((sum, c) => sum + countWritingText(c.body), 0),
    chapters: chapters.map(({ id, title, body }) => ({
      id,
      title,
      hash: createHash('sha256').update(body).digest('hex'),
    })),
  }
  await db.query(
    'INSERT INTO editions(id,work_id,base_snapshot_id,parent_snapshot_id,payload,published_at) VALUES($1,$2,$3,$4,$5,coalesce($6,now()))',
    [version, id, baseVersion, body.parent?.version || null, payload, date],
  )
  await db.query(
    'INSERT INTO passages(edition,chapter,body) SELECT $1,* FROM unnest($2::text[],$3::text[])',
    [version, chapters.map((c) => c.id), chapters.map((c) => c.body)],
  )
}
// The same user-created name may arrive with different case or spacing from
// desktop, mobile and a follower who got here before the first publication.
export async function registerCircles(db, names) {
  if (!names.length) return []
  const keys = names.map(fandomKey)
  await db.query(
    `INSERT INTO fandom_names(identity,name)
    SELECT * FROM unnest($1::text[],$2::text[]) ORDER BY 1 ON CONFLICT DO NOTHING`,
    [keys, names],
  )
  const { rows } = await db.query('SELECT identity,name FROM fandom_names WHERE identity=ANY($1)', [keys])
  const registered = new Map(rows.map((row) => [row.identity, row.name]))
  return keys.map((key) => registered.get(key))
}
export function publicationTargets(world, authorId, fandoms, { characters, tags, entities = [] }) {
  return [
    ['world', world],
    ['author', authorId],
    ...characters.map((c) => ['character', world + ':' + c]),
    ...fandoms.map((name) => ['fandom', name]),
    ...tags.map((t) => ['tag', t]),
    ...entities.filter(isCentral).map((e) => ['entity', e.id]),
  ]
}
async function notifyPublication(db, item, body) {
  const { owner, world, version } = item
  const pairs = publicationTargets(world, owner, body.fandoms, body)
  await db.query(
    `INSERT INTO messages(recipient,actor,kind,edition) SELECT DISTINCT r.owner,$1,'update',$2
   FROM relations r JOIN unnest($3::text[],$4::text[]) AS t(kind,target) USING(kind,target)
   WHERE r.verb='follow' AND r.owner<>$1`,
    [owner, version, pairs.map((p) => p[0]), pairs.map((p) => p[1])],
  )
  if (body.parent) {
    await db.query(
      `INSERT INTO messages(recipient,actor,kind,edition) SELECT owner,$1,'branch',$2 FROM works WHERE id=$3 AND owner<>$1`,
      [owner, version, body.parent.id],
    )
  }
}
const publication = submission.extend({ publicationId: z.uuid().optional() })
export async function publish(req) {
  const { id: owner } = participant(req)
  const input = publication.parse(req.body)
  const {
    id: existing,
    expected,
    world: rootId,
    from,
    draft,
    revision,
    publicationId,
    connections: links,
    ...body
  } = input
  const token = publicationId || (draft && 'draft:' + draft + ':' + revision)
  const digest = token && createHash('sha256').update(JSON.stringify(input)).digest('hex')
  publicText({ ...body, connections: links })
  validateArchive(body)
  if (body.opening) {
    valid(body.kind === 'world' && openingAvailable({ ...body, connections: links }),
      '开场所选内容在这个阅读进度还不可见，请重新选择。')
  }
  const root = isCircleRoot({ ...body, world: rootId })
  valid(!existing === !expected, '修订时请提供原版本。')
  valid(root ? !from && !rootId && !body.at : Boolean(rootId) && body.kind !== 'world', '请确认原作世界。')
  valid(
    !body.allowAdoption ||
      (!root && body.diff.length && !['discussion', 'recommendation'].includes(body.kind)),
    '请先填写授权采纳的二创设定。',
  )
  valid(
    root || (!body.objects.length && !body.facts.length && !body.map && !body.mapAt),
    '原作设定只能由原作者发布。',
  )
  valid(!['comic', 'illustration'].includes(body.kind) || body.images.length, '请为这份作品上传图片。')
  valid(body.kind === 'recommendation' ? body.recommend : !body.recommend, '请核对被推荐的作品。')
  body.tags = tagNames(body.tags)
  if (body.tagAt) {
    const times = new Map()
    for (const [tag, at] of Object.entries(body.tagAt)) {
      const name = canonicalTag(tag)
      valid(!times.has(name) || times.get(name) === at, '同一个标签的公开时间不同。')
      times.set(name, at)
    }
    body.tagAt = Object.fromEntries(times)
  }
  body.excerpt = excerptFrom(body.chapters[0].body, body.excerpt)
  const linked = body.images.flatMap((img) => img.links)
  if (!body.cover) body.cover = body.images.find((img) => !img.at && !img.chapter && !img.conceal)?.id || ''
  valid(
    !body.map ||
      !body.images.some((img) => img.id === body.map && ((img.at && img.at !== body.mapAt) || img.conceal)),
    '请单独选用一张公开底图。',
  )
  valid(
    !body.cover || !body.images.some((i) => i.id === body.cover && (i.at || i.chapter || i.conceal)),
    '请单独选用一张可公开的封面。',
  )
  return transaction(async (db) => {
    if (token) {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [owner, token])
      const receipt = await one(
        db,
        `SELECT r.digest,r.edition AS version,w.id,w.world_id AS world
        FROM publication_receipts r JOIN editions e ON e.id=r.edition JOIN works w ON e.work_id=w.id
        WHERE r.owner=$1 AND r.request=$2`,
        [owner, token],
      )
      if (receipt) {
        check(receipt.digest === digest, '这份预览已发出，修改后请重新预览。', 409)
        const { id, version, world } = receipt
        return { id, version, world }
      }
    }
    const id = existing || randomUUID(),
      version = randomUUID(),
      world = root ? id : rootId
    // A single world lock serializes a rights change with downstream first publication.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [world])
    const view = await catalog(db, req)
    const last = existing && view.get(existing)
    if (last) {
      check(last.authorId === owner, '只能修订自己的作品。', 403)
      check(last.version === expected, '版本已更新，请重新加载。', 409)
      valid(last.world === world && last.kind === body.kind, '修订不能改变原作或作品类型。')
    }
    const selected = body.fandoms ?? last?.fandoms ?? []
    body.fandoms = fandomList(selected)
    let baseVersion = version
    let publicObjects = body.objects
    if (root) {
      const ids = new Set(body.objects.map((o) => o.id))
      valid(
        [...body.characters, ...body.related, ...linked].every((id) => ids.has(id)),
        '请选择已公开的条目。',
      )
    } else {
      const p = last?.parent || from || { id: world, version: view.get(world).version }
      const source = view.get(p.id, p.version)
      const upstream = view.detail(source)
      body.fandoms = fandomList([...(source.fandoms || []), ...selected])
      valid(body.fandoms.length <= 8, '含来源作品最多可关联 8 个同人圈。')
      valid(source.world === world && upstream.attribution.length < 24, '分支来源不属于这个世界或层次过深。')
      check(
        upstream.policy.fork ||
          (!p.chapter &&
            ((body.kind === 'discussion' && source.id === world) || body.kind === 'recommendation')),
        '原作者未开放分支。',
        403,
      )
      check(upstream.policy.ai || body.ai === 'human', '原作者未开放 AI 创作。', 403)
      check(!RIGHTS.some((k) => body.policy[k] && !upstream.policy[k]), '授权不得超过上游作品。', 403)
      if (body.recommend) valid(body.recommend === source.id && !p.chapter, '推荐必须关联该作品的公开版本。')
      if (last && from)
        valid(
          p.version === from.version &&
            p.id === from.id &&
            p.chapter === from.chapter &&
            p.paragraph === from.paragraph &&
            p.placement === from.placement,
          '修订不能改变分支起点。',
        )
      body.parent = last ? last.parent : await anchorFor(db, source, p, view)
      baseVersion = source.baseVersion
      if (source.id === world && p.chapter) body.at = p.chapter
      if (body.allowAdoption)
        valid(
          [source, ...view.chain(source)].every(
            (o) => o.id === world || (o.allowAdoption && view.heads.get(o.id).allowAdoption),
          ),
          '上游作品未授权设定采纳。',
        )
      const rootVersion = view.get(world, baseVersion)
      if (body.at)
        valid(
          rootVersion.chapters.some((c) => c.id === body.at) &&
            (view.seen(rootVersion, body.at) || (source.id === world && p.chapter === body.at)),
          '请先读完选定的原作章节。',
        )
      const ref = view.forAuthor(source, body.at, undefined, p.chapter)
      publicObjects = ref.objects
      // Links unlock per picture. Only the story's own cast and references gate the entire work.
      const ids = new Set([...body.characters, ...body.related])
      valid(
        [...ids, ...linked].every((id) => ref.objects.some((o) => o.id === id)),
        '请只引用分支起点前公开的档案。',
      )
      valid(
        body.characters.every((id) => ref.objects.some((o) => o.id === id && o.kind === 'person')),
        '角色引用不正确。',
      )
      if (body.mode === 'viewpoint') valid(body.characters.length > 0, '请选择视角人物。')
      if (body.mode === 'alternative') valid(body.diff.length > 0, '请写下改变的前提。')
      body.gates = unique(
        rootVersion.objects
          .filter((o) => ids.has(o.id))
          .map((o) => o.at)
          .filter(Boolean),
      )
    }
    await verifyAssets(db, body, owner)
    body.fandoms = await registerCircles(db, body.fandoms)
    const item = { id, version, world, owner, baseVersion, existing: expected }
    await persist(db, item, body)
    const entities = await bindEdition(db, item, body, links, publicObjects)
    if (draft) {
      const result = await db.query('DELETE FROM drafts WHERE id=$1 AND owner=$2 AND revision=$3', [
        draft,
        owner,
        revision,
      ])
      check(result.rowCount === 1, '草稿已在别处变更，请重新打开。', 409)
    }
    await notifyPublication(db, item, { ...body, entities })
    if (token)
      await db.query('INSERT INTO publication_receipts(owner,request,digest,edition) VALUES ($1,$2,$3,$4)', [
        owner,
        token,
        digest,
        version,
      ])
    return { id, version, world }
  })
}
