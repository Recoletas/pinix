import { chapterLinks } from './continuity.mjs'
import { z } from 'zod'
import { readKey, splitParagraphs } from '../content.mjs'
import { applyTaste } from '../readingTaste.mjs'
import { pool, check, rows, transaction } from './database.mjs'
import { allComments, catalog, passage } from './catalog.mjs'
import { login } from './auth.mjs'
import { fileLink } from './media.mjs'
import { key, publicationTargets } from './publish.mjs'
import { isCentral } from '../discovery.mjs'

const follows = (items, kind, target) => items.some((f) => f.type === kind && f.id === target)
function rank(item, friends, lists, prefs, temporary) {
  const scores = []
  if (!temporary) {
    const tags = [...(prefs.reading?.tags || []), ...(prefs.worlds?.[item.world] || [])]
    const signals = prefs.paused ? {} : prefs.learned || {}
    if (follows(friends, 'author', item.authorId)) scores.push([40, '关注的作者'])
    const interest = item.fandoms.find((name) => follows(friends, 'fandom', name))
    if (interest) scores.push([28, '关注了「' + interest + '」'])
    if (follows(friends, 'world', item.world)) scores.push([26, '关注的世界'])
    const topic = item.entities.find((e) => isCentral(e) && follows(friends, 'entity', e.id))
    if (topic) scores.push([36, '关注了「' + topic.name + '」'])
    if (item.characters.some((id) => follows(friends, 'character', item.world + ':' + id)))
      scores.push([34, '关注的角色'])
    if (lists.some((l) => follows(friends, 'list', l.id) && l.works.includes(item.id)))
      scores.push([24, '关注的合集'])
    for (const t of item.tags) {
      if (follows(friends, 'tag', t) || tags.includes(t)) scores.push([16, '喜欢的标签「' + t + '」'])
      else if (signals[t] > 0) scores.push([Math.min(10, signals[t] * 2), '你喜欢或收藏过「' + t + '」'])
    }
    if (item.kind === prefs.reading?.kind) scores.push([12, '常读体裁'])
  }
  if (item.featured) scores.push([14, '原作者精选'])
  scores.sort((a, b) => b[0] - a[0])
  const reason = temporary ? '' : scores[0]?.[1] || ''
  return { ...item, reason, score: temporary ? 0 : scores.reduce((n, [v]) => n + v, 0) }
}
async function messages(db, user, view) {
  const following = view.relations.filter((r) => r.verb === 'follow')
  const batch = await rows(
    db,
    `SELECT m.*,a.name FROM messages m JOIN readers a ON a.id=m.actor
   WHERE recipient=$1 ORDER BY m.id DESC LIMIT 150`,
    [user],
  )
  const commentVersions = [...new Set(batch.filter((m) => m.comment).map((m) => m.edition))]
  const comments = commentVersions.length
    ? view.comments(
        await rows(db, allComments + ' WHERE c.edition=ANY($1) ORDER BY c.created_at', [commentVersions]),
      )
    : new Map()
  const result = []
  for (const m of batch) {
    const work = view.versions.get(m.edition),
      comment = comments.get(m.comment)
    if (
      view.blocked('author', m.actor) ||
      (m.edition && !view.allowed(work)) ||
      (m.comment && (!comment || comment.folded))
    )
      continue
    if (work && m.kind === 'update') {
      // A subscription to an unrevealed identity must not disclose its appearance in this work.
      const visible = view.discovery(work)
      const targets = publicationTargets(work.world, work.authorId, work.fandoms || [], visible)
      if (!targets.some(([kind, id]) => follows(following, kind, id))) continue
    }
    const item = { id: m.id, kind: m.kind, actor: m.actor, name: m.name, date: m.created_at, read: m.seen }
    if (work) Object.assign(item, { work: work.id, title: work.title, version: work.version })
    if (comment) {
      item.comment = comment.id
      item.chapter = comment.chapter
      item.paragraph = comment.paragraph
      item.snippet =
        Array.from(comment.text || '')
          .slice(0, 64)
          .join('') + ((comment.text?.length || 0) > 64 ? '…' : '')
    }
    result.push(item)
  }
  return result
}
// Use only comments that still have a visible, current target. No folded reply
// can move a topic up the list or increment its visible count.
function threadStats(links, viewer) {
  const stats = new Map()
  for (const c of links.comments) {
    if (c.folded) continue
    const item = stats.get(c.workId) || { comments: 0 }
    item.comments++
    if (c.paragraph == null) {
      // chapterLinks delivers visible comments oldest first. Paragraph comments
      // stay in the reader, including when a chapter is revised.
      item.lastReply = c.date
      item.replyChapter = c.chapter
      if (viewer && c.authorId === viewer) item.participated = true
    }
    stats.set(c.workId, item)
  }
  return stats
}
function connectBranch(w, links, view) {
  const branch = links.branches.get(w.id)
  if (branch?.quotation) w.quotation = branch.quotation
  if (branch?.matches) {
    w.parent.currentVersion = view.heads.get(w.parent.id).version
    if (w.plot) w.plot.currentParagraph = branch.paragraph
  }
}
export async function home(req) {
  const user = req.user,
    uid = user?.id,
    prefs = user?.preferences || {}
  const view = await catalog(pool, req)
  const items = Array.from(view.heads.values()).filter(view.allowed)
  const visible = new Set(items.map((w) => w.id))
  const worlds = Object.fromEntries(items.filter((i) => i.world === i.id).map((w) => [w.id, view.archive(w)]))
  const [collections, totals, links, drafts, inbox, cases] = await Promise.all([
    rows(pool, 'SELECT id,owner,title,items FROM collections ORDER BY created_at DESC'),
    rows(
      pool,
      "SELECT verb,target,count(*)::int AS count FROM relations WHERE verb IN ('like','save') AND target=ANY($1) GROUP BY verb,target",
      [[...visible]],
    ),
    chapterLinks(pool, view, items, { feed: true }),
    uid
      ? rows(
          pool,
          "SELECT id,content->>'title' AS title,revision,edited_at AS date FROM drafts WHERE owner=$1 ORDER BY edited_at DESC",
          [uid],
        )
      : [],
    uid ? messages(pool, uid, view) : [],
    uid
      ? rows(
          pool,
          `SELECT id,decision,reason,CASE WHEN target=$1 THEN appeal END AS appeal,reporter=$1 AS reported,work_id AS work,comment,created_at AS date FROM cases WHERE reporter=$1 OR (target=$1 AND decision<>'open') ORDER BY created_at DESC`,
          [uid],
        )
      : [],
  ])
  const stats = threadStats(links, uid)
  const counts = new Map(totals.map((t) => [t.verb + ':' + t.target, t.count]))
  const lists = collections
    .filter((l) => !view.blocked('author', l.owner))
    .map(({ items, ...list }) => ({ ...list, works: items.filter((id) => visible.has(id)) }))
    .filter((l) => l.works.length || l.owner === uid)
  const friends = view.relations.filter((r) => r.verb === 'follow').map(({ type, id }) => ({ type, id }))
  const feed = items
    .map((row) =>
      rank(
        {
          ...view.card(row),
          likes: counts.get('like:' + row.id) || 0,
          saves: counts.get('save:' + row.id) || 0,
          ...(stats.get(row.id) || { comments: 0 }),
        },
        friends,
        lists,
        prefs,
        req.temporary,
      ),
    )
  const trail = req.temporary ? [] : applyTaste(feed, prefs)
  feed.sort((a, b) => b.score - a.score || b.date - a.date)
  const byId = new Map(feed.map((w) => [w.id, w]))
  const visibleTags = new Set(feed.flatMap((item) => item.tags))
  const learned = Object.fromEntries(
    Object.entries(prefs.learned || {}).filter(([tag]) => visibleTags.has(tag)),
  )
  for (const w of feed) {
    const p = w.parent
    if (!p) continue
    connectBranch(w, links, view)
    const question = byId.get(p.id)
    if (question?.kind === 'prompt' && p.version === question.version && !question.answer && !w.recommend) {
      question.answer = { id: w.id, title: w.title, author: w.author, excerpt: w.excerpt, ai: w.ai }
    }
  }
  const progress = Object.fromEntries(
    Object.entries(view.progress).filter(([k]) => visible.has(k.split(':')[0])),
  )
  const reactions = view.relations
    .filter((r) => ['like', 'save'].includes(r.verb) && visible.has(r.id))
    .map((r) => ({ type: r.verb, id: r.id }))
  const people = new Map(items.map((w) => [w.authorId, w.author]))
  for (const m of inbox) people.set(m.actor, m.name)
  const self = uid ? { id: uid, name: user.name, moderator: user.moderator, muted: user.muted } : null
  const blocks = view.relations
    .filter((r) => r.verb === 'block')
    .map(({ type, id }) => ({
      type,
      id,
      label:
        type === 'entity'
          ? [...view.heads.values()].flatMap((w) => view.discovery(w).entities).find((e) => e.id === id)
              ?.name || '已屏蔽的关联'
          : view.heads.get(id)?.title ||
            [...view.heads.values()].find((i) => i.authorId === id)?.author ||
            id,
    }))
  return {
    feed,
    worlds,
    progress,
    positions: links.positions,
    drafts,
    self,
    lists,
    reactions,
    follows: friends,
    blocks,
    messages: inbox,
    cases,
    people: [...people].map(([id, name]) => ({ id, name })),
    preferences: { ...prefs, learned: req.temporary ? {} : learned, trail },
    inviteRequired: Boolean(process.env.PINIX_INVITE_CODE),
    trialConfigured: Boolean(process.env.PINIX_MODEL && process.env.PINIX_API_URL),
    freeTrial: Boolean(process.env.PINIX_API_KEY),
  }
}
async function read(req) {
  const view = await catalog(pool, req)
  const row = view.get(req.params.id, req.query.version)
  const chapter = req.query.chapter ? row.chapters.find((c) => c.id === req.query.chapter) : row.chapters[0]
  check(chapter)
  const root = view.versions.get(row.baseVersion)
  const readableRootChapters = view.originWindow(row, chapter.id).chapters.map((ch) => ch.id)
  const [body, threads, rootPassageRows] = await Promise.all([
    passage(pool, row, chapter.id),
    chapterLinks(pool, view, [row], { chapter: chapter.id }),
    readableRootChapters.length
      ? rows(pool, 'SELECT chapter,body FROM passages WHERE edition=$1 AND chapter=ANY($2)', [
          root.version,
          readableRootChapters,
        ])
      : [],
  ])
  const paragraphs = splitParagraphs(body)
  const rootPassages = new Map(rootPassageRows.map((p) => [p.chapter, splitParagraphs(p.body)]))
  const siblingIds = [...threads.branches].filter(([, branch]) => branch.matches).map(([id]) => id)
  const references = new Set(view.referencePictures(row, chapter.id).map((pic) => pic.placement))
  const media = view.pictures(row, chapter.id, true).map(({ id, ...pic }) => ({
    ...pic,
    reference: references.has(pic.placement),
    url: fileLink(id, row),
  }))
  const result = view.card(row, chapter.id)
  const versions = [...view.versions.values()]
    .filter((v) => v.id === row.id && view.allowed(v))
    .map((v) => ({ version: v.version, date: v.date }))
  return {
    ...result,
    chapter: chapter.id,
    chapterTitle: chapter.title,
    paragraphs,
    siblingIds,
    branchPoints: Object.fromEntries(siblingIds.map((id) => [id, threads.branches.get(id).paragraph])),
    comments: threads.comments,
    diff: row.diff,
    style: row.style,
    credit: row.credit,
    attribution: view.detail(row).attribution,
    references: view.references(row, media, chapter.id, rootPassages, paragraphs),
    versions,
    media,
  }
}
async function progress(req) {
  const count = z.int().nonnegative()
  const { id, version, chapter, sample } = z
    .strictObject({
      id: key,
      version: key,
      chapter: key,
      sample: z.strictObject({ foreground: count, backtracks: count, discussions: count }).optional(),
    })
    .parse(req.body)
  check(req.viewer, '请重新打开应用后再试。', 400)
  const view = await catalog(pool, req)
  const row = view.get(id, version)
  check(row.chapters.some((c) => c.id === chapter))
  return transaction(async (db) => {
    await db.query(
      'INSERT INTO progress(viewer,edition,chapter) VALUES ($1,$2,$3) ON CONFLICT(viewer,edition,chapter) DO UPDATE SET viewed_at=now()',
      [req.viewer, version, chapter],
    )
    if (req.user && !req.temporary && !req.user.preferences.paused) {
      const event = view.progress[readKey(row, chapter)] ? 'reread' : 'read'
      await db.query(
        `INSERT INTO observations(reader,event,subject,reading_sample)
       SELECT id,$2,$3,CASE WHEN preferences->>'shareReading'='true' THEN $4::jsonb END
       FROM readers WHERE id=$1 AND COALESCE(preferences->>'paused','false')<>'true'`,
        [req.user.id, event, row.id, sample],
      )
    }
    return { ok: true }
  })
}
async function savePosition(req) {
  const { id, version, chapter, paragraph, placement, ratio } = z
    .strictObject({
      id: key,
      version: key,
      chapter: key,
      paragraph: z.int().nonnegative().nullable().optional(),
      placement: key.nullable().optional(),
      ratio: z.number().min(0).max(1).nullable().optional(),
    })
    .parse(req.body)
  check(req.viewer, '请重新打开应用后再试。', 400)
  const view = await catalog(pool, req)
  const row = view.get(id, version)
  check(row.chapters.some((c) => c.id === chapter))
  if (placement)
    check(
      view.pictures(row, chapter).some((pic) => pic.placement === placement),
      '插图位置已变化。',
      409,
    )
  await pool.query(
    `INSERT INTO reading_positions(viewer,work_id,edition,chapter,paragraph,ratio,placement,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,now())
     ON CONFLICT(viewer,work_id) DO UPDATE
     SET edition=EXCLUDED.edition,chapter=EXCLUDED.chapter,paragraph=EXCLUDED.paragraph,ratio=EXCLUDED.ratio,placement=EXCLUDED.placement,updated_at=now()`,
    [req.viewer, id, version, chapter, paragraph ?? null, ratio ?? null, placement ?? null],
  )
  return { ok: true }
}
export function readingRoutes(router) {
  router.post('/temporary/end', async (req, res) => {
    check(req.temporary, '当前没有临时阅读记录。', 400)
    await pool.query('DELETE FROM progress WHERE viewer=$1', [req.viewer])
    await pool.query('DELETE FROM reading_positions WHERE viewer=$1', [req.viewer])
    res.json({ ok: true })
  })
  router.get('/home', async (req, res) => res.json(await home(req)))
  router.get('/archive/:id', async (req, res) => {
    const { chapter, version } = req.query
    const range = chapter && version && { id: req.params.id, version, chapter }
    const view = await catalog(pool, req, range)
    const row = view.get(req.params.id, version)
    check(row.id === row.world)
    const archive = view.archive(row, chapter)
    if (range && req.query.include === 'works') {
      const items = [...view.heads.values()].filter(
        (w) => w.world === row.id && w.id !== row.id && view.allowed(w),
      )
      const links = await chapterLinks(pool, view, [row, ...items], { feed: true })
      const stats = threadStats(links, req.user?.id)
      // The work menu and chapter list must use the same projected names as the archive.
      archive.book = view.card(row)
      archive.works = items.map((item) => {
        const card = view.card(item)
        connectBranch(card, links, view)
        return Object.assign(card, stats.get(item.id))
      })
    }
    res.json(archive)
  })
  router.get('/read/:id', async (req, res) => res.json(await read(req)))
  router.post('/progress', async (req, res) => res.json(await progress(req)))
  router.post('/position', async (req, res) => res.json(await savePosition(req)))
  router.post('/messages', async (req, res) => {
    const { id } = login(req)
    await pool.query('UPDATE messages SET seen=true WHERE recipient=$1 AND ($2::bigint IS NULL OR id=$2)', [
      id,
      z.string().regex(/^\d+$/u).optional().parse(req.body.id),
    ])
    res.json({ ok: true })
  })
}
