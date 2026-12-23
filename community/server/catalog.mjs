import { visiblePictures } from '@pinax/core/contracts/communityPictures'
import { samplePlates, editions as samples } from '../sampler.mjs'
import { acl, archiveAt, readerArchive, discoveryFields, summary, readKey } from '../content.mjs'
import { check, rows, one } from './database.mjs'
import { fileLink } from './media.mjs'
import { entityIndex } from './discovery.mjs'

const editionsSql = `SELECT w.id,w.owner AS "authorId",w.world_id AS world, w.current_version=e.id AS head, w.hidden,w.featured,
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
  }
  return item
}
export async function catalog(db, req) {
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
  // Authors can see all of their chapters before reading them.
  const seen = (item, at) => read(item, at) || req.user?.id === item.authorId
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
    if (req.user?.id === row.authorId) return true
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
  function archive(row) {
    const view = withVisual(row, readerArchive(row, seen, (id) => fileLink(id, row, true)))
    view.map = fileLink(view.map, row)
    return view
  }
  function card(row) {
    const selected = summary(detail(row), discovery(row), seen, read)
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
  function atOrigin(row, at, chapter) {
    const root = versions.get(row.baseVersion)
    let last = root.chapters.length - 1
    for (const limit of [
      row.id === root.id ? chapter : '',
      ...chain(row)
        .concat(row)
        .flatMap((w) => [w.at, w.parent?.id === root.id ? w.parent.chapter : '']),
    ].filter(Boolean)) {
      const i = root.chapters.findIndex((c) => c.id === limit)
      check(i >= 0, '分支起点不属于该原作版本。', 400)
      last = Math.min(i, last)
    }
    // Keep the selectable read chapters separate from the selected reference cutoff.
    const chapters = root.chapters.slice(0, last + 1).filter((c) => seen(root, c.id))
    if (at) {
      const selected = root.chapters.findIndex((c) => c.id === at)
      check(selected >= 0, '参考章不属于该原作版本。', 400)
      last = Math.min(last, selected)
    }
    const range = new Set(root.chapters.slice(0, last + 1).map((c) => c.id))
    const view = withVisual(
      root,
      archiveAt(root, (work, id) => range.has(id) && seen(work, id)),
    )
    return { ...view, chapters }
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
  function pictures(row, chapter) {
    return visiblePictures(row, chapter, seen, atOrigin(row).objects)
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
  function references(row, media, chapterId = '', chapterPassages = null, currentParagraphs = []) {
    const root = versions.get(row.baseVersion)
    const { objects, facts, map } =
      row.id === root.id ? withVisual(root, archiveAt(root, seen)) : atOrigin(row, '', chapterId)
    const order = new Map(root.chapters.map((ch, i) => [ch.id, i]))
    const currentOrder =
      row.id === root.id && chapterId
        ? (order.get(chapterId) ?? root.chapters.length - 1)
        : root.chapters.length - 1
    // Filter objects/facts to <= currentChapter for original works so reading Ch 1 never spoils Ch 2 even if Ch 2 was read before.
    const inScope = (at) => !at || !order.has(at) || order.get(at) <= currentOrder
    const scopedObjects = objects.filter((o) => inScope(o.at))
    const scopedObjectIds = new Set(scopedObjects.map((o) => o.id))
    const scopedFacts = facts.filter(
      (f) => inScope(f.at) && scopedObjectIds.has(f.subject) && (!f.object || scopedObjectIds.has(f.object)),
    )
    const termsOf = (o) =>
      [o.name, ...(o.aliases || [])].filter((t) => typeof t === 'string' && t.trim().length >= 2)
    const chapterText = currentParagraphs.join('\n')
    const selected = new Set([...(row.related || []), ...row.characters, ...media.flatMap((m) => m.links)])
    if (chapterText) {
      for (const o of scopedObjects) {
        if (termsOf(o).some((term) => chapterText.includes(term))) selected.add(o.id)
      }
    }
    if (!selected.size) return
    // Include directly related unlocked objects so clicking a relationship pill inside the drawer always resolves.
    const expanded = new Set(selected)
    for (const o of scopedObjects) {
      if (!selected.has(o.id)) continue
      for (const rel of o.related || []) if (scopedObjectIds.has(rel)) expanded.add(rel)
    }
    for (const f of scopedFacts) {
      if (selected.has(f.subject) || selected.has(f.object)) {
        if (scopedObjectIds.has(f.subject)) expanded.add(f.subject)
        if (f.object && scopedObjectIds.has(f.object)) expanded.add(f.object)
      }
    }
    const linked = scopedObjects
      .filter((o) => expanded.has(o.id))
      .sort((a, b) => (order.get(a.at) ?? -1) - (order.get(b.at) ?? -1))
    const byId = new Map(scopedObjects.map((o) => [o.id, o.name]))
    const chapterTitleMap = new Map(root.chapters.map((ch) => [ch.id, ch.title]))
    // Collect visible public pictures from the root world linked to any expanded object.
    const objectPictures = new Map()
    for (const ch of root.chapters) {
      if (!inScope(ch.id)) continue
      for (const pic of visiblePictures(root, ch.id, seen, scopedObjects)) {
        for (const oid of pic.links || []) {
          if (!expanded.has(oid)) continue
          if (!objectPictures.has(oid)) objectPictures.set(oid, [])
          const list = objectPictures.get(oid)
          if (!list.some((p) => p.placement === pic.placement)) {
            list.push({
              placement: pic.placement,
              caption: pic.caption || '',
              chapter: pic.chapter || ch.id,
              after: pic.after,
              url: fileLink(pic.id, root),
            })
          }
        }
      }
    }
    // Build prior passage mentions & character itinerary from already-read chapters up to currentChapter.
    const placeObjects = scopedObjects.filter((o) => o.kind === 'place')
    const scanMentions = (o) => {
      const seenLoc = new Set()
      const list = []
      const pushLine = (chId, paraIdx, quote) => {
        const k = chId + ':' + paraIdx
        if (seenLoc.has(k) || !inScope(chId)) return
        seenLoc.add(k)
        const places =
          o.kind === 'person'
            ? placeObjects
                .filter((pl) => termsOf(pl).some((term) => quote.includes(term)))
                .map((pl) => ({ id: pl.id, name: pl.name }))
            : []
        list.push({
          chapter: chId,
          chapterTitle: chapterTitleMap.get(chId) || '',
          paragraph: paraIdx,
          quote: Array.from(quote).slice(0, 96).join('') + (quote.length > 96 ? '…' : ''),
          places,
        })
      }
      for (const line of o.passages || []) {
        if (seen(root, line.chapter) || (row.id === root.id && line.chapter === chapterId)) {
          pushLine(line.chapter, line.paragraph, line.quote)
        }
      }
      if (chapterPassages) {
        const terms = termsOf(o)
        if (terms.length) {
          for (const ch of root.chapters) {
            if (!inScope(ch.id)) break
            const paras = chapterPassages.get(ch.id)
            if (!paras) continue
            for (let i = 0; i < paras.length && list.length < 10; i++) {
              if (terms.some((term) => paras[i].includes(term))) pushLine(ch.id, i, paras[i])
            }
            if (list.length >= 10) break
          }
        }
      }
      return list.sort(
        (a, b) => (order.get(a.chapter) ?? 0) - (order.get(b.chapter) ?? 0) || a.paragraph - b.paragraph,
      )
    }
    return {
      id: root.id,
      version: root.version,
      title: root.title,
      chapter: chapterId,
      map: linked.some((o) => Number.isFinite(o.x)) ? fileLink(map, root) : '',
      objects: linked.map(({ id, name, aliases, text, visual, at, kind, x, y, related }) => ({
        id,
        name,
        aliases: aliases || [],
        text,
        visual: visual || '',
        at,
        unlockedHere: Boolean(chapterId && at === chapterId && seen(root, chapterId)),
        kind,
        x,
        y,
        related: (related || []).filter((rid) => expanded.has(rid)),
        pictures: objectPictures.get(id) || [],
        passages: scanMentions({
          id,
          name,
          aliases,
          kind,
          passages: scopedObjects.find((x) => x.id === id)?.passages,
        }),
      })),
      facts: scopedFacts
        .filter((f) => expanded.has(f.subject) || expanded.has(f.object))
        .sort((a, b) => (order.get(a.at) ?? -1) - (order.get(b.at) ?? -1))
        .map((f) => ({
          id: f.id,
          subject: f.subject,
          object: f.object,
          name: byId.get(f.subject),
          objectName: f.object ? byId.get(f.object) : '',
          text: f.text,
          at: f.at,
          chapterTitle: chapterTitleMap.get(f.at) || '',
          unlockedHere: Boolean(chapterId && f.at === chapterId && seen(root, chapterId)),
        })),
    }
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
