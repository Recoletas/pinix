import { visiblePictures } from '@pinax/core/contracts/communityPictures'
import { samplePlates, fixtureEditions as samples } from '../sampler.mjs'
import { readingReferences } from '../readingReferences.mjs'
import { acl, archiveAt, readerArchive, chapterWindow, discoveryFields, summary, readKey } from '../content.mjs'
import { check, rows, one } from './database.mjs'
import { fileLink } from './media.mjs'
import { entityIndex } from './discovery.mjs'

const editionsSql = `SELECT w.id,w.owner AS "authorId",w.world_id AS world, w.current_version=e.id AS head, (w.hidden OR w.withdrawn_at IS NOT NULL) AS hidden,w.featured,
 r.name AS author,r.sample,e.id AS version,e.base_snapshot_id AS "baseVersion",e.published_at AS date,e.payload
 FROM works w JOIN editions e ON e.work_id=w.id JOIN readers r ON r.id=w.owner ORDER BY e.published_at DESC`
const credit = ({ id, version, title, author, authorId }) => ({ id, version, title, author, authorId })
export function editionFrom({ payload, ...row }) {
  const item = { ...payload, ...row }
  if (row.sample && samplePlates[row.version]) {
    item.images = samplePlates[row.version]
    // The bundled demo may already be seeded. Keep its static reading material in sync with offline mode.
    const demo = samples.find((s) => s.version === row.version)
    if (demo.objects) item.objects = demo.objects
    if (demo.facts) item.facts = demo.facts
  }
  return item
}
export async function catalog(db, req, range) {
  const editions = await rows(db, editionsSql)
  const entities = await entityIndex(db)
  const scenes = await rows(
    db,
    'SELECT edition, origin, reveal_at AS chapter, paragraph, kind FROM plot_links',
  )
  const history = await rows(
    db,
    `SELECT e.work_id AS id,p.edition AS version,p.chapter,extract(epoch FROM p.viewed_at)*1000 AS time
       FROM progress p JOIN editions e ON e.id=p.edition WHERE p.viewer=$1`,
    [req.viewer],
  )
  const savedPositions = await rows(
    db,
    `SELECT work_id AS id,edition AS version,chapter,paragraph,placement,ratio,extract(epoch FROM updated_at)*1000 AS time
       FROM reading_positions WHERE viewer=$1`,
    [req.viewer],
  )
  const relations = req.user
    ? await rows(db, 'SELECT verb,kind AS type,target AS id FROM relations WHERE owner=$1', [req.user.id])
    : []
  const versions = new Map(),
    heads = new Map(),
    workVersions = new Map()
  const byScene = new Map(scenes.map((s) => [s.edition, s]))
  for (const stored of editions) {
    const item = editionFrom(stored)
    item.entities = entities.get(item.version) || []
    versions.set(item.version, item)
    if (item.head) heads.set(item.id, item)
    if (!workVersions.has(item.id)) workVersions.set(item.id, [])
    workVersions.get(item.id).push(item)
  }
  // Chapter-level content identity: inherit reading state across unchanged chapters of the same work.
  const multiWorks = [...workVersions.entries()].filter(([, list]) => list.length > 1).map(([id]) => id)
  const chapterDigest = new Map()
  if (multiWorks.length) {
    const legacyEditions = []
    for (const id of multiWorks) {
      const list = workVersions.get(id)
      const allHashed = list.every((item) => item.chapters.every((ch) => Boolean(ch.hash)))
      if (allHashed) {
        for (const item of list)
          for (const ch of item.chapters) chapterDigest.set(item.version + ':' + ch.id, ch.hash)
      } else {
        for (const item of list) legacyEditions.push(item.version)
      }
    }
    if (legacyEditions.length) {
      const legacy = await rows(
        db,
        'SELECT edition,chapter,md5(body) AS digest FROM passages WHERE edition=ANY($1)',
        [legacyEditions],
      )
      for (const p of legacy) chapterDigest.set(p.edition + ':' + p.chapter, 'md5:' + p.digest)
    }
  }
  const sameChapter = (workId, versionA, versionB, chapterId) => {
    if (versionA === versionB) return true
    const a = chapterDigest.get(versionA + ':' + chapterId)
    const b = chapterDigest.get(versionB + ':' + chapterId)
    return Boolean(a && b && a === b)
  }
  const progress = Object.fromEntries(history.map((h) => [readKey(h, h.chapter), Number(h.time)]))
  if (multiWorks.length && history.length) {
    for (const h of history) {
      const siblings = workVersions.get(h.id)
      if (!siblings || siblings.length < 2) continue
      const t = Number(h.time)
      for (const item of siblings) {
        if (item.version === h.version) continue
        if (!sameChapter(h.id, h.version, item.version, h.chapter)) continue
        const targetKey = readKey(item, h.chapter)
        if (!progress[targetKey] || t > progress[targetKey]) progress[targetKey] = t
      }
    }
  }
  const positions = Object.fromEntries(savedPositions.map((p) => [p.id, p]))
  const read = (item, at) => Boolean(progress[readKey(item, at)])
  // An explicit rereading limit also applies to the author's own branches.
  const root = range && versions.get(range.version)
  if (range) check(root?.id === range.id && root.world === root.id && read(root, range.chapter))
  const window = range && chapterWindow(root, read, [range.chapter])
  const seen = (item, at) => {
    if (range && item.id === range.id)
      return window.seen(root, at) && sameChapter(root.id, root.version, item.version, at)
    return read(item, at) || req.user?.id === item.authorId
  }
  const blocks = relations.filter((r) => r.verb === 'block')
  const blocked = (type, id) => blocks.some((r) => r.type === type && r.id === id)
  const blockedTags = new Set(blocks.filter((r) => r.type === 'tag').map((r) => r.id))
  const projections = new Map()
  function discovery(row) {
    if (!projections.has(row.version)) {
      const root = versions.get(row.baseVersion)
      const view = row.id === root.id ? archiveAt(root, seen) : atOrigin(row)
      const revealed = (at) => (view.chapters ? view.chapters.some((ch) => ch.id === at) : seen(root, at))
      projections.set(
        row.version,
        discoveryFields(row, root, view.objects, revealed, (at) => seen(row, at)),
      )
    }
    return projections.get(row.version)
  }
  const muted = (row) =>
    blocked('author', row.authorId) ||
    blocked('work', row.id) ||
    blocked('world', row.world) ||
    row.fandoms?.some((name) => blocked('fandom', name)) ||
    (blocks.some((r) => r.type === 'entity') &&
      discovery(row).entities.some((e) => blocked('entity', e.id))) ||
    (blockedTags.size > 0 && discovery(row).tags.some((t) => blockedTags.has(t)))
  const parent = (row) => row.parent && versions.get(row.parent.version)
  function plot(row) {
    const scene = byScene.get(row.version)
    if (!scene || scene.origin !== row.parent?.version || !seen(parent(row), scene.chapter)) return
    const { chapter, paragraph, kind } = scene
    return { ...row.parent, chapter, paragraph, kind }
  }
  function chain(row) {
    const result = []
    while (row.parent) {
      row = parent(row)
      check(row)
      result.unshift(row)
    }
    return result
  }
  function allowed(row) {
    if (
      !row ||
      row.hidden ||
      muted(row) ||
      (req.user?.preferences.hideGenerated && row.ai === 'generated' && req.user.id !== row.authorId)
    )
      return false
    if (!row.parent) return true
    const ancestor = parent(row)
    if (!ancestor || ancestor.id !== row.parent.id || !allowed(ancestor) || muted(heads.get(ancestor.id)))
      return false
    if (!range && req.user?.id === row.authorId) return true
    const point = byScene.get(row.version)
    if (range && point && !seen(ancestor, point.chapter)) return false
    if (row.parent.chapter && !seen(ancestor, row.parent.chapter)) return false
    if (
      row.parent.placement &&
      !pictures(ancestor, row.parent.chapter).some((p) => p.placement === row.parent.placement)
    )
      return false
    const root = versions.get(row.baseVersion)
    if (row.at && !seen(root, row.at)) return false
    return !row.gates?.some((at) => at && !seen(root, at))
  }
  function get(id, version) {
    const row = version ? versions.get(version) : heads.get(id)
    check(row && row.id === id && allowed(row))
    return row
  }
  function detail(row) {
    const parents = chain(row)
    return {
      ...row,
      policy: acl(row, [heads.get(row.id), ...parents, ...parents.map((o) => heads.get(o.id))]),
      attribution: parents.map(credit),
      worldTitle: versions.get(row.baseVersion).title,
    }
  }
  function withVisual(root, view) {
    const visualMap = new Map((root.objects || []).map((o) => [o.id, o.visual || '']))
    return {
      ...view,
      objects: view.objects.map((o) => ({ ...o, visual: visualMap.get(o.id) || '' })),
    }
  }
  function archive(row, at) {
    if (at) check(row.id === row.world && row.chapters.some((c) => c.id === at && seen(row, at)))
    const canRead = at ? chapterWindow(row, seen, [at]).seen : seen
    return publicArchive(row, canRead)
  }
  function publicArchive(root, canRead) {
    return withVisual(root, readerArchive(root, canRead, (id, small) => fileLink(id, root, small)))
  }
  function card(row, chapter) {
    let fields
    if (chapter) {
      const root = versions.get(row.baseVersion)
      const scope = originWindow(row, chapter)
      const here = chapterWindow(row, seen, [chapter])
      fields = discoveryFields(row, root, archiveAt(root, scope.seen).objects,
        (id) => scope.seen(root, id), (id) => here.seen(row, id))
    }
    const selected = summary(detail(row), fields || discovery(row), seen, read)
    const point = plot(row)
    if (point) selected.plot = { kind: point.kind, chapter: point.chapter, paragraph: point.paragraph }
    selected.featured = row.head && row.featured
    selected.cover = fileLink(row.cover, row)
    selected.thumbnail = fileLink(row.cover, row, true)
    if (row.recommend) {
      if (!allowed(heads.get(row.recommend))) delete selected.recommend
      else selected.recommendation = credit(parent(row))
    }
    return selected
  }
  function originWindow(row, chapter) {
    const root = versions.get(row.baseVersion)
    const limits = [
      row.id === root.id ? chapter : '',
      ...chain(row).concat(row).flatMap((w) => [w.at, w.parent?.id === root.id ? w.parent.chapter : '']),
    ].filter(Boolean)
    for (const id of limits) {
      check(root.chapters.some((c) => c.id === id), '分支起点不属于该原作版本。', 400)
    }
    return chapterWindow(root, seen, limits)
  }
  function atOrigin(row, at, chapter) {
    const root = versions.get(row.baseVersion)
    const scope = originWindow(row, chapter)
    // The writer's reference selector still lists other eligible chapters.
    if (at) check(root.chapters.some((c) => c.id === at), '参考章不属于该原作版本。', 400)
    const visible = at ? chapterWindow(root, scope.seen, [at]).seen : scope.seen
    return { ...withVisual(root, archiveAt(root, visible)), chapters: scope.chapters }
  }
  function forAuthor(row, at, actor, chapter) {
    const view = atOrigin(row, at, chapter)
    // A viewpoint can see only facts explicitly assigned to that character.
    if (actor) {
      check(
        view.objects.some((o) => o.id === actor && o.kind === 'person'),
        '该人物不在此处的已知范围内。',
        400,
      )
      view.facts = view.facts.filter((f) => f.knownBy.includes(actor))
      view.objects = view.objects
        .filter((o) => o.id === actor)
        .map(({ id, kind, name, text, visual }) => ({ id, kind, name, text, visual: visual || '' }))
    }
    delete view.map
    return view
  }
  function pictures(row, chapter, reading = false) {
    const canRead = reading ? chapterWindow(row, seen, [chapter]).seen : seen
    return visiblePictures(row, chapter, canRead, atOrigin(row, '', reading ? chapter : '').objects)
  }
  function referencePictures(row, chapter, at, actor) {
    const policy = detail(row).policy
    if (!chapter || !policy.fork || !policy.ai) return []
    const current = heads.get(row.id)
    const permits = (work) => {
      const order = work.chapters.map((c) => c.id)
      const cutoff = order.indexOf(chapter)
      if (cutoff < 0) return []
      const inRange = (w, c) => order.indexOf(c) <= cutoff && seen(w, c)
      // A revision can remove a character or a reference chapter. Historical reading must
      // still work, but no image from the new scope is granted by that old selection.
      const root = versions.get(work.baseVersion)
      if (at && !root.chapters.some((c) => c.id === at)) return []
      const { objects } = atOrigin(work, at, chapter)
      const scope = actor ? objects.filter((o) => o.id === actor && o.kind === 'person') : objects
      if (actor && !scope.length) return []
      return visiblePictures(work, chapter, inRange, scope).filter((pic) => pic.reference)
    }
    const now = permits(current)
    if (row.version === current.version) return now
    return permits(row).filter((pic) =>
      now.some((head) => head.placement === pic.placement && head.id === pic.id),
    )
  }
  function references(row, media, chapter = '', passages = null, paragraphs = []) {
    const root = versions.get(row.baseVersion)
    const scope = originWindow(row, chapter)
    const projected = publicArchive(root, scope.seen)
    return readingReferences({ root, row, chapter, archive: projected, chapters: scope.chapters, media, passages, paragraphs })
  }
  function comments(list) {
    const projected = new Map()
    for (const comment of list) {
      const w = versions.get(comment.edition)
      if (
        !w ||
        !allowed(w) ||
        comment.hidden ||
        blocked('author', comment.authorId) ||
        (comment.reply && !projected.has(comment.reply))
      )
        continue
      const { id, paragraph, reply, chapter } = comment
      if ((comment.spoiler_at && !seen(w, comment.spoiler_at)) || projected.get(reply)?.folded)
        projected.set(id, { id, paragraph, reply, folded: true })
      else
        projected.set(id, {
          id,
          paragraph,
          reply,
          chapter,
          authorId: comment.authorId,
          author: comment.author,
          text: comment.body,
          quote: comment.quote,
        })
    }
    return projected
  }
  return {
    get,
    card,
    plot,
    discovery,
    versions,
    heads,
    allowed,
    detail,
    chain,
    archive,
    originWindow,
    forAuthor,
    pictures,
    referencePictures,
    references,
    progress,
    positions,
    sameChapter,
    relations,
    seen,
    blocked,
    comments,
  }
}
export async function passage(db, item, chapter) {
  const part = await one(db, 'SELECT body FROM passages WHERE edition=$1 AND chapter=$2', [
    item.version,
    chapter,
  ])
  check(part)
  return part.body
}
export const allComments = `SELECT c.*,r.name AS author,c.owner AS "authorId" FROM comments c JOIN readers r ON r.id=c.owner`
