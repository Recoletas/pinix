import { log } from 'node:console'
import { migrate, transaction, pool } from './database.mjs'
import { anchorFor, persist, registerCircles } from './publish.mjs'
import { bindEdition } from './discovery.mjs'
import { issueIndex } from '../readingIssue.mjs'
import { editions as catalogue, fixtureEditions } from '../sampler.mjs'
import { splitParagraphs } from '../content.mjs'

const editions = process.argv.includes('--fixtures') ? fixtureEditions : catalogue
try {
  await migrate()
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('pinix.seed'))")
    const ids = editions.map((w) => w.id)
    const existing = new Set(
      (await db.query('SELECT id FROM works WHERE id=ANY($1)', [ids])).rows.map((w) => w.id),
    )
    for (const item of editions) {
      if (existing.has(item.id)) {
        const prior = await db.query(
          `SELECT payload FROM editions e JOIN works w ON w.id=e.work_id
          JOIN readers r ON r.id=w.owner WHERE r.sample AND e.id=$1 AND w.id=$2`,
          [item.version, item.id],
        )
        if (!prior.rowCount) throw Error('试读作品标识已占用 · ' + item.id)
        continue
      }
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
        at: item.at || item.fork || '',
        setting: item.setting || '',
        credit: item.credit || '',
        mapAt: item.mapAt || '',
        ...(item.opening && { opening: item.opening }),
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
    // Index older seeded databases as well. Never replace a reader's history or an edition.
    for (const item of editions) {
      const base = editions.find((w) => w.id === item.world)
      await registerCircles(db, item.fandoms || [])
      const indexed = await db.query('SELECT 1 FROM work_entities WHERE edition=$1 LIMIT 1', [item.version])
      if (indexed.rowCount) continue
      if (item.scene) {
        const part = base.chapters.find((ch) => ch.id === item.scene.chapter)
        await anchorFor(db, base, { ...item.scene, quote: splitParagraphs(part.body)[item.scene.paragraph] })
      }
      await bindEdition(db, item, item, issueIndex[item.id], base.objects || [], item.scene)
    }
    log('试读库新增 ' + (editions.length - existing.size) + ' 篇，已有作品和互动保持原样。')
  })
} finally {
  await pool.end()
}
