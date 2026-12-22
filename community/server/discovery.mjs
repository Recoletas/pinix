import { z } from 'zod'
import { bindings, parts, plotKind, relationship, ties } from '../discovery.mjs'
import { fandomKey, fandomName } from '../fandoms.mjs'
import { check, rows } from './database.mjs'

const name = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .refine((v) => /[\p{L}\p{N}]/u.test(v) && !/[\p{Cc}\p{Cf}]/u.test(v))
const at = z.string().max(128).default('')
export const connections = z.strictObject({
  people: z
    .array(
      z.strictObject({
        name,
        role: z.enum(Object.keys(parts)),
        object: at,
        at,
        fandom: z
          .string()
          .max(64)
          .default('')
          .refine((s) => !s || Boolean(fandomName(s))),
      }),
    )
    .max(40)
    .default([]),
  themes: z.array(z.strictObject({ name, at })).max(12).default([]),
  relationships: z
    .array(
      z.strictObject({
        type: z.enum(Object.keys(ties)),
        participants: z.array(z.int().nonnegative()).min(2).max(6),
        directed: z.boolean(),
        at,
      }),
    )
    .max(20)
    .default([]),
})

export async function entityIndex(db, edition = null) {
  const list = await rows(
    db,
    `SELECT w.edition,w.slot,coalesce(c.id,p.id) AS id,
    coalesce(c.name,p.name) AS name,coalesce(p.kind,'relationship') AS kind,
    f.name AS fandom,w.object_id AS object,w.role,w.participants,w.directed,w.relation_kind AS type,w.reveal_at AS at
    FROM work_entities w LEFT JOIN public_entities p ON p.id=w.entity LEFT JOIN public_entities c ON c.id=p.canonical
    LEFT JOIN fandom_names f ON p.fandom=f.identity WHERE ($1::text IS NULL OR w.edition=$1) ORDER BY w.edition,w.slot`,
    [edition],
  )
  const result = new Map()
  for (const { edition, slot, ...item } of list) {
    if (!result.has(edition)) result.set(edition, [])
    result.get(edition)[slot] = item
  }
  return result
}

export function subscriptionTargets(entries) {
  return entries.map((e) => (e.kind === 'relationship' ? relationship(e, entries) : e)).filter(Boolean)
}

export async function bindEdition(db, item, body, input, objects, scene) {
  const { version, world } = item
  const p = body.parent
  const story = scene || p
  const kind = plotKind(body)
  if (kind && story?.chapter && (story.paragraph != null || story.placement)) {
    await db.query(
      'INSERT INTO plot_links(edition,origin,reveal_at,paragraph,kind) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [version, p.version, story.chapter, story.paragraph, kind],
    )
  }
  const chapterIds = new Set(body.chapters.map((c) => c.id))
  const valid = (pass, message) => check(pass, message, 422)
  for (const [tag, chapter] of Object.entries(body.tagAt || {}))
    valid(body.tags.includes(tag) && chapterIds.has(chapter), '请核对标签及其揭示章节。')
  if (!input) return []
  const choices = connections.parse(input)
  const entries = bindings(choices, world)
  if (!entries.length) return []
  for (const [i, e] of entries.entries()) {
    valid(!e.at || chapterIds.has(e.at), '请选择本次发布的揭示章节。')
    if (e.kind === 'relationship') {
      valid(
        e.participants.every((n) => n < choices.people.length) &&
          (!e.directed || e.participants.length === 2) &&
          relationship(e, entries),
        '请为关系选择不同的人物，单向关系限两人。',
      )
    } else {
      valid(
        !e.fandom || body.fandoms?.some((s) => fandomKey(s) === fandomKey(e.fandom)),
        '公共人物须来自已确认的圈子。',
      )
      valid(
        !e.object || objects.some((o) => o.id === e.object && o.kind === 'person'),
        '请选择已公开的人物档案。',
      )
      await db.query(
        `INSERT INTO public_entities(id,kind,name,fandom,world)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [
          e.id,
          e.kind,
          e.name,
          e.fandom ? fandomKey(e.fandom) : null,
          e.kind === 'person' && !e.fandom ? world : null,
        ],
      )
    }
    await db.query(
      `INSERT INTO work_entities(edition,slot,entity,object_id,role,participants,relation_kind,directed,reveal_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
      [version, i, e.id, e.object || null, e.role, e.participants, e.type, e.directed, e.at || null],
    )
  }
  const resolved = subscriptionTargets((await entityIndex(db, version)).get(version))
  valid(new Set(resolved.map((e) => e.id)).size === entries.length, '同一人物、关系或主题只需关联一次。')
  return resolved
}

// Only the owner receives this editable projection, never an anonymous lookup.
export function editConnections(entries) {
  const result = { people: [], themes: [], relationships: [] }
  for (const e of entries) {
    const at = e.at || ''
    if (e.kind === 'person')
      result.people.push({ name: e.name, fandom: e.fandom || '', object: e.object || '', role: e.role, at })
    if (e.kind === 'theme') result.themes.push({ name: e.name, at })
    if (e.kind === 'relationship')
      result.relationships.push({ participants: e.participants, directed: e.directed, type: e.type, at })
  }
  return result
}
