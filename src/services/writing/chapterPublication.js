import {
  publicPolicy,
  excerptFrom,
  selectWorkChapter,
  selectObject,
  selectFact,
  splitParagraphs,
} from '@pinax/core/contracts/communityPublication'
import { alignPictures } from '@pinax/core/contracts/communityPictures'
import { identity, manuscript, publicKinds } from '../../../shared/publicManuscript'
import { publicConnections, publicationTags } from '../../../shared/publicConnections'
import { library, chapterKey, keyFor, worldKey } from './privateLibrary'

// A local chapter and an edition share a public key only. Author notes, the
// writing cursor, drafts and their chapter/ledger IDs have no public fields.
export function bookChoices(bookId) {
  return library.snapshot(async (tx) => {
    const book = (await tx.read(keyFor('book', bookId)))?.value
    if (!book) throw Error('这本书已移除。')
    const heads = new Map((await tx.list()).map((h) => [h.key, h]))
    const chapters = book.chapterIds.map((source) => {
      const h = heads.get(chapterKey(book.id, source))
      return { id: identity(book, source), source, title: h.title, count: h.count, revision: h.revision }
    })
    const settings = book.worldbookId && await tx.read(worldKey(bookId, book.worldbookId))
    const world = settings?.value
    const atlas = world?.pinixMap
    const mapPhoto = atlas && settings.photos.find(p => p.hash === atlas.hash)
    const pins = new Map(atlas?.nodes.map(({ entryId, x, y }) => [entryId, { x, y }]))
    const objects = (world?.entries || [])
      .filter((o) => o.name && publicKinds[o.type] && o.kernelStatus !== 'deprecated')
      .map(({ id, name, type, links }) => ({
        id: identity(book, id),
        name,
        kind: publicKinds[type],
        links: (links || []).map((key) => identity(book, key)),
        related: [],
        pin: pins.get(id),
        text: '',
        at: '',
      }))
    return { id: bookId, title: book.title, chapters, objects, mapPhoto }
  })
}

export function beginEdition(book, current, prior) {
  const included = new Set(prior?.chapters.map((c) => c.id) || [])
  const chapters = book.chapters.map((c) => ({ ...c, selected: included.has(c.id) || c.source === current }))
  const archive = book.objects.map((o) => {
    const known = prior?.objects.find((p) => p.id === o.id)
    return { ...o, ...known, selected: !!known }
  })
  for (const o of prior?.objects || [])
    if (!archive.some((c) => c.id === o.id)) archive.push({ ...o, selected: true })
  // A new drawing never inherits positions from a previous edition.
  for (const o of archive) {
    if (Number.isFinite(o.x) && prior?.map) o.showOn = prior.map
  }
  return {
    chapters,
    archive,
    originalMap: prior?.map || '',
    privateMap: book.mapPhoto && 'local-' + book.mapPhoto.hash,
    title: prior?.title || book.title,
    complete: prior?.complete || false,
    ai: prior?.ai || 'human',
    fandoms: prior?.fandoms || [],
    connections: prior?.connections,
    opening: prior?.opening,
    policy: prior?.policy || { ...publicPolicy },
    credit: prior?.credit || '',
    tags: prior?.tags.join('，') || '',
    tagAt: prior?.tagAt,
    excerpt: prior?.excerpt || '',
    images: prior?.images || [],
    cover: prior?.cover || '',
    map: prior?.map || '',
    mapAt: prior?.mapAt || '',
  }
}

export function selectedChapters(book, selection) {
  return library.snapshot(async (tx) =>
    Promise.all(
      selection
        .filter((c) => c.selected)
        .map(async (c) => {
          const row = await tx.read(chapterKey(book.id, c.source))
          if (row?.value?.revision !== c.revision) throw Error('章节已变动，请返回原稿重新选章。')
          const chapter = { id: c.id, title: c.title, body: manuscript(c, row.value.content) }
          return { chapter, photos: row.photos }
        }),
    ),
  )
}

export function releasePreview(form, chosen, prior) {
  const title = form.title.trim()
  if (!title || !chosen.length) throw Error('请填写书名并选择章节。')
  const chapters = chosen.map(({ chapter }) => {
    if (!chapter.body.trim()) throw Error('《' + chapter.title + '》还没有正文。')
    return selectWorkChapter({ kind: 'world' }, chapter)
  })
  const ids = new Set(chapters.map((c) => c.id))
  const objects = form.archive
    .filter((o) => o.selected)
    .map((o) => {
      const original = o.showOn === form.originalMap
      const pin = form.map && form.map === o.showOn &&
        (original ? o : form.map === form.privateMap && o.pin)
      return {
        ...selectObject({ ...o, x: pin?.x, y: pin?.y, pinFact: original ? o.pinFact : '' }),
        visual: o.visual || '',
      }
    })
  const selected = new Set(objects.map((o) => o.id))
  const facts = (prior?.facts || [])
    .filter((f) => selected.has(f.subject) && (!f.object || selected.has(f.object)))
    .map(selectFact)
  for (const o of objects) o.related = o.related.filter((id) => selected.has(id))
  for (const f of facts) f.knownBy = f.knownBy.filter((id) => selected.has(id))
  for (const item of [...objects, ...facts, ...objects.flatMap((o) => o.reveals || []), { at: form.mapAt }]) {
    if (item.at && !ids.has(item.at)) throw Error('有档案或底图的揭示章节未选中。')
  }
  const { tags, tagAt } = publicationTags(form.tags, form.tagAt, chapters)
  const images = alignPictures(form.images, new Map(chapters.map((c) => [c.id, splitParagraphs(c.body)])))
  for (const pic of images) {
    if (pic.links?.some((id) => !selected.has(id))) throw Error('插图仍关联未选的档案，请重新选择。')
  }
  const body = {
    title,
    kind: 'world',
    chapters,
    objects,
    facts,
    cover: form.cover,
    map: form.map,
    mapAt: form.mapAt,
    images,
    ...(prior
      ? {
          id: prior.id,
          expected: prior.expected,
          characters: prior.characters.filter((id) => selected.has(id)),
          related: prior.related.filter((id) => selected.has(id)),
        }
      : {}),
    ...publicConnections(form.connections, chapters, objects, form.fandoms),
    ...(form.opening && { opening: form.opening }),
    ai: form.ai,
    complete: form.complete,
    policy: { ...form.policy },
    fandoms: [...form.fandoms],
    credit: form.credit.trim(),
    tags,
    tagAt,
    excerpt: excerptFrom(chapters[0].body, form.excerpt),
  }
  return JSON.parse(JSON.stringify(body))
}

export function changes(prev, next) {
  const result = []
  for (const c of next.chapters) {
    const old = prev.chapters.find((p) => p.id === c.id)
    if (!old) result.push('新增 · ' + c.title)
    else if (old.title !== c.title || old.body !== c.body) result.push('修订 · ' + c.title)
  }
  for (const c of prev.chapters)
    if (!next.chapters.some((p) => p.id === c.id)) result.push('移出新版 · ' + c.title)
  return result
}
