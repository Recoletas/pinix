import { z } from 'zod'
import { login, participant } from './auth.mjs'
import { catalog } from './catalog.mjs'
import { chapterLinks } from './continuity.mjs'
import { check, pool, rows, transaction } from './database.mjs'
import { fileLink } from './media.mjs'
import { key } from './publish.mjs'

function eligible(row, world, view) {
  if (
    row.world !== world ||
    row.id === world ||
    !row.head ||
    !row.allowAdoption ||
    !row.diff.length ||
    !view.allowed(row)
  )
    return false
  if (!view.detail(row).policy.fork) return false
  return view
    .chain(row)
    .every((p) => p.id === world || (p.allowAdoption && view.heads.get(p.id).allowAdoption))
}
async function ownedView(req, db, world) {
  const user = login(req)
  const view = await catalog(db, req)
  const original = view.get(world)
  check(
    original.world === world && original.authorId === user.id,
    '仅原作者可以查看或管理这部作品的反馈。',
    403,
  )
  return view
}
export function adoptionRoutes(router) {
  router.get('/studio/:world', async (req, res) => {
    const world = key.parse(req.params.world)
    const view = await ownedView(req, pool, world)
    const original = view.get(world)
    const [passages, links, receipts] = await Promise.all([
      rows(pool, 'SELECT chapter,length(body)::int AS words FROM passages WHERE edition=$1', [
        original.version,
      ]),
      chapterLinks(pool, view, [original], { studio: true }),
      rows(pool, 'SELECT edition,line FROM adoptions WHERE owner=$1', [req.user.id]),
    ])
    const wordsByChapter = new Map(passages.map((p) => [p.chapter, p.words]))
    const commentsByChapter = new Map()
    for (const c of links.comments.reverse()) {
      if (!commentsByChapter.has(c.chapter)) commentsByChapter.set(c.chapter, [])
      commentsByChapter.get(c.chapter).push(c)
    }
    const creations = []
    const forksByChapter = new Map()
    const accepted = new Set(receipts.map((r) => r.edition + ':' + r.line))
    const offers = []
    for (const row of view.heads.values()) {
      if (row.world !== world || row.id === world || !view.allowed(row)) continue
      const detail = view.detail(row)
      if (links.branches.get(row.id)?.matches) {
        forksByChapter.set(row.parent.chapter, (forksByChapter.get(row.parent.chapter) || 0) + 1)
      }
      creations.push({
        id: row.id,
        version: row.version,
        kind: row.kind,
        fandoms: row.fandoms || [],
        title: row.title,
        author: row.author,
        excerpt: row.excerpt,
        fromChapter: links.branches.get(row.id)?.matches ? row.parent.chapter : '',
        featured: Boolean(row.featured),
        cover: fileLink(row.cover || view.pictures(row, row.chapters[0].id)[0]?.id, row, true),
        credit: row.credit,
        unread: row.chapters.filter((c) => !view.seen(row, c.id)).map((c) => c.id),
        allowAdoption: Boolean(row.allowAdoption),
        allowExport: Boolean(detail.policy.export),
        date: row.date,
      })
      if (eligible(row, world, view)) {
        for (const [line, text] of row.diff.entries()) {
          offers.push({
            id: row.id,
            version: row.version,
            line,
            text,
            title: row.title,
            author: row.author,
            accepted: accepted.has(row.version + ':' + line),
          })
        }
      }
    }
    const chapters = original.chapters.map((ch) => ({
      id: ch.id,
      title: ch.title,
      hash: ch.hash || '',
      words: wordsByChapter.get(ch.id) || 0,
      forks: forksByChapter.get(ch.id) || 0,
      comments: commentsByChapter.get(ch.id) || [],
    }))
    res.json({
      world: { id: original.id, version: original.version, title: original.title },
      chapters,
      history: links.history.reverse(),
      creations: creations.sort(
        (a, b) => Number(b.featured) - Number(a.featured) || new Date(b.date) - new Date(a.date),
      ),
      offers,
    })
  })
  router.get('/offers/:world', async (req, res) => {
    const world = key.parse(req.params.world)
    const view = await ownedView(req, pool, world)
    const receipts = await rows(pool, 'SELECT edition,line FROM adoptions WHERE owner=$1', [req.user.id])
    const accepted = new Set(receipts.map((r) => r.edition + ':' + r.line))
    const offers = []
    for (const row of view.heads.values()) {
      if (!eligible(row, world, view)) continue
      const { version, id, author, title, diff } = row
      for (const [line, text] of diff.entries()) {
        offers.push({ id, version, line, text, title, author, accepted: accepted.has(version + ':' + line) })
      }
    }
    res.json(offers)
  })
  // The grant is re-read immediately before the local write. Notify only after the client confirms it.
  router.post('/adoptions', async (req, res) => {
    const user = participant(req)
    const { world, version, id, line, confirm } = z
      .strictObject({ world: key, version: key, id: key, line: z.int().nonnegative(), confirm: z.boolean() })
      .parse(req.body)
    const result = await transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [world])
      const view = await ownedView(req, db, world)
      const row = view.get(id, version)
      check(eligible(row, world, view) && row.diff[line], '授权或作品版本已变化，请重新查看。', 409)
      if (!confirm) {
        const saved = await db.query('SELECT 1 FROM adoptions WHERE edition=$1 AND line=$2', [version, line])
        check(!saved.rowCount, '已采纳该设定。', 409)
        return { text: row.diff[line], author: row.author, title: row.title }
      }
      await db.query('INSERT INTO adoptions(edition,line,owner) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
        version,
        line,
        user.id,
      ])
      if (user.id !== row.authorId)
        await db.query(
          "INSERT INTO messages(recipient,actor,kind,edition) VALUES($1,$2,'adopt',$3) ON CONFLICT DO NOTHING",
          [row.authorId, user.id, version],
        )
      return { ok: true }
    })
    res.json(result)
  })
}
