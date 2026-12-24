import {
  WORK_FORMAT,
  manifest,
  selectWorkChapter,
  selectObject,
  selectFact,
} from '@pinax/core/contracts/communityPublication'
import { exportCard } from '@pinax/core/contracts/communityTavern'
import { archiveAt } from '../content.mjs'
import { check, one, rows, transaction } from './database.mjs'
import { catalog } from './catalog.mjs'
import { login } from './auth.mjs'
import { cardPNG, publishedImage } from './media.mjs'

async function asset(db, row, id) {
  const contents = await publishedImage(db, row, id)
  check(contents, '公开图片缺失，无法完整导出。', 409)
  return { id, type: 'image/webp', base64: contents.toString('base64') }
}
async function exportEdition(db, view, row) {
  check(row.policy.export, '作者未授权导出。', 403)
  check(
    row.chapters.every((c) => view.seen(row, c.id)),
    '读完这篇作品后才能导出完整正文。',
    403,
  )
  const raw = await rows(db, 'SELECT body,chapter FROM passages WHERE edition=$1', [row.version])
  const texts = new Map(raw.map((p) => [p.chapter, p.body]))
  const chapters = row.chapters.map((c) => selectWorkChapter(row, { ...c, body: texts.get(c.id) }))
  // A reader can finish a branch before the underlying world has revealed every linked place.
  const visible = new Map()
  const illustrated = new Set((row.images || []).map((pic) => pic.chapter || chapters[0].id))
  for (const id of illustrated) {
    const pictures = view.pictures(row, id)
    const references = pictures.some((p) => p.reference) ? view.referencePictures(row, id) : []
    for (const pic of pictures) {
      visible.set(pic.placement, {
        links: pic.links,
        reference: references.some((r) => r.placement === pic.placement),
      })
    }
  }
  const images = (row.images || []).flatMap((pic, index) => {
    const projected = visible.get(pic.placement || 'plate-' + index)
    return projected ? [{ ...pic, ...projected }] : []
  })
  const {
    id,
    version,
    world,
    kind,
    title,
    authorId,
    author,
    complete,
    ai,
    mode,
    excerpt,
    style,
    credit,
    cover,
    map,
    mapAt,
    at,
    recommend,
  } = row
  const { tags, characters, related } = view.discovery(row)
  const work = {
    fandoms: row.fandoms || [],
    id,
    version,
    world,
    kind,
    title,
    authorId,
    author,
    complete,
    ai,
    tags,
    characters,
    related,
    mode,
    excerpt,
    style,
    credit,
    images,
    cover,
    map,
    mapAt,
    at,
    recommend,
    chapters,
    objects: row.objects.map(selectObject),
    facts: row.facts.map(selectFact),
  }
  const assets = []
  for (const file of new Set([map, cover, ...images.map((i) => i.id)].filter(Boolean)))
    assets.push(await asset(db, row, file))
  return { format: WORK_FORMAT, manifest: manifest(row), work, assets }
}
function tavern(view, row) {
  check(row.policy.tavern && row.id === row.world, '原作者未授权角色卡与世界书导出。', 403)
  const { objects, facts } = archiveAt(row, view.seen)
  const { id, version, title, author, authorId } = row
  return {
    title,
    author,
    version,
    objects,
    facts,
    attribution: [...row.attribution, { id, version, title, author, authorId }],
  }
}
export function exchangeRoutes(router) {
  router.get(['/export/:id', '/tavern/:id', '/tavern/:id/:person.png'], async (req, res) => {
    login(req)
    const value = await transaction(async (db) => {
      const owner = await one(db, 'SELECT world_id FROM works WHERE id=$1', [req.params.id])
      check(owner)
      await db.query('SELECT pg_advisory_xact_lock_shared(hashtext($1))', [owner.world_id])
      const { version, chapter } = req.query
      const range = chapter && { id: req.params.id, version, chapter }
      const view = await catalog(db, req, range)
      const row = view.detail(view.get(req.params.id, version))
      if (req.path.startsWith('/export/')) {
        if (req.query.studio) {
          const root = view.get(req.query.studio)
          check(
            root.id === row.world && row.id !== root.id && root.authorId === req.user.id,
            '仅限该作品的原作者。',
            403,
          )
          check(row.head, '二创已有新版本，请刷新后再收入参考。', 409)
        }
        return exportEdition(db, view, row)
      }
      const projected = tavern(view, row)
      const person = req.params.person
      if (!person) return projected
      check(projected.objects.some((o) => o.id === person && o.kind === 'person'))
      return { png: await cardPNG(exportCard(projected, person, 'v2'), exportCard(projected, person, 'v3')) }
    })
    res.json(value)
  })
}
