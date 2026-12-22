import { log } from 'node:console'
import { migrate, transaction, pool } from './database.mjs'
import { anchorFor, persist } from './publish.mjs'
import { editions } from '../sampler.mjs'
import { splitParagraphs } from '../content.mjs'

try {
  await migrate()
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('pinix.seed'))")
    const ids = editions.map((w) => w.id)
    const existing = new Set(
      (await db.query('SELECT id FROM works WHERE id=ANY($1)', [ids])).rows.map((w) => w.id),
    )
    for (const item of editions) {
      if (existing.has(item.id)) continue
      const {
        id,
        version,
        authorId,
        world,
        title,
        kind,
        excerpt,
        tags,
        chapters,
        parent,
        author,
        policy,
        characters,
        ai,
        mode,
        date,
      } = item
      await db.query('INSERT INTO readers(id,name,sample) VALUES($1,$2,true) ON CONFLICT(id) DO NOTHING', [
        authorId,
        author,
      ])
      const base = editions.find((w) => w.id === world)
      const payload = {
        fandoms: item.fandoms || [],
        title,
        kind,
        excerpt,
        tags,
        chapters,
        policy,
        characters,
        ai,
        mode,
        complete: true,
        related: [],
        style: '',
        diff: item.diff || [],
        at: item.fork || '',
        objects: item.objects || [],
        facts: item.facts || [],
        map: item.map || '',
        cover: item.cover,
        images: item.images,
      }
      if (parent) {
        const part = base.chapters.find((ch) => ch.id === parent.chapter)
        payload.parent = await anchorFor(db, base, {
          ...parent,
          quote: part && splitParagraphs(part.body)[parent.paragraph],
        })
      }
      await persist(db, { id, owner: authorId, version, world, date, baseVersion: base.version }, payload)
    }
    log('试读库新增 ' + (editions.length - existing.size) + ' 篇，已有作品和互动保持原样。')
  })
} finally {
  await pool.end()
}
