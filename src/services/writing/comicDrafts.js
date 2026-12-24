import { createComicPageRepository } from '@pinax/core/media/comicPageStore'
import { createComicScriptService } from '@pinax/core/media/comicScriptService'
import { createNarrativeAssetModule } from '@pinax/core/media/narrativeAssets'
import { comicFrames } from '../media/comicFrames'
import { readComicPosition } from '../media/comicPositions'
import { library, keyFor, makeEntry } from './privateLibrary'
import { photoReference } from './privatePictures'

// Only the pure normalizer is used. This editor has no legacy asset store.
const normalizeSourceRefs = createNarrativeAssetModule({}).normalizeSourceRefs

// The Core synchronous port sees only the page loaded inside this transaction.
// Both the private row and its image references are committed by writingStorage.
function repository(current) {
  let serialized
  const storage = {
    getItem: () => serialized ?? JSON.stringify(current ? [current] : []),
    setItem: (_, data) => {
      serialized = data
    },
  }
  return createComicPageRepository({
    storageKeys: { COMIC_PAGES: 'page' },
    getStorage: () => storage,
    normalizeSourceRefs,
    emitChanged() {},
  })
}

export function comicPosition(row, explicit) {
  const hint = row.cursor && {
    projectId: row.bookId,
    pageId: row.id,
    panelId: row.cursor.panelId,
    pane: 'panel',
    section: 'panels',
  }
  const saved = readComicPosition(row.bookId, [row.value], row.id, hint ? [hint] : [])
  return row.value.panels.find((p) => p.id === explicit)?.id || saved?.panelId || row.value.panels[0].id
}

export function restorePage(bookId, value, photos, cursor) {
  const panels = value.panels
  const ids = new Map(photos.map((p) => [p.id, p.hash]))
  if (
    !bookId ||
    bookId !== value.projectId ||
    !Array.isArray(panels) ||
    panels.length !== 2 ||
    ids.size !== photos.length ||
    new Set(panels.map((p) => p.id)).size !== panels.length ||
    panels.some(
      (p) =>
        !p.id ||
        !Array.isArray(p.imageTakeIds) ||
        p.imageTakeIds.some((id) => !ids.has(id)) ||
        (p.selectedTakeId && !p.imageTakeIds.includes(p.selectedTakeId)),
    ) ||
    !Array.isArray(value.links) ||
    value.links.some(
      (link) =>
        !panels.some((p) => p.id === link.panelId) ||
        !link.refId ||
        (link.refType === 'image' && (!ids.has(link.refId) || ids.get(link.refId) !== link.hash)),
    ) ||
    !panels.some((p) => p.id === cursor?.panelId)
  )
    throw Error('画页和原图或停笔位置不符，未导入。')
  const page = repository().createComicPage(value)
  return makeEntry('comic', { ...page, links: value.links }, bookId)
}

const visualKinds = { character: 'character', location: 'location', item: 'prop' }
export function cardLink(entry, version) {
  return {
    refType: 'worldbook-entry',
    refId: entry.id,
    version,
    name: entry.name,
    excerpt: (entry.appearance || entry.content || '').slice(0, 240),
    kind: visualKinds[entry.type],
  }
}
export function passageLink(chapter, range) {
  if (!range) return
  const excerpt = chapter.value.content.slice(range.start, range.end)
  if (!excerpt) return
  return {
    refType: 'chapter',
    refId: chapter.id,
    version: chapter.value.revision,
    name: chapter.value.title,
    start: range.start,
    end: range.end,
    nodeId: range.nodeId,
    excerpt,
  }
}
export function markLink(page, panelId, source) {
  if (!source) return
  page.links = page.links.filter(
    (l) => l.panelId !== panelId || l.refId !== source.refId || l.refType !== source.refType,
  )
  page.links.push({ ...source, panelId })
}

export function attachImage(row, panelId, photo, asReference = false) {
  const p = row.value.panels.find((p) => p.id === panelId)
  let ref = row.photos.find((item) => item.hash === photo.hash)
  if (!ref) {
    ref = photoReference(photo)
    row.photos.push(ref)
  }
  if (!asReference) {
    if (!p.imageTakeIds.includes(ref.id)) p.imageTakeIds.push(ref.id)
    p.selectedTakeId = ref.id
    p.generationStatus = 'ready'
  }
  markLink(row.value, panelId, { refType: 'image', refId: ref.id, hash: ref.hash, reference: asReference })
}

export function readShots(text, source) {
  const { normalizeComicPanelDirection } = repository()
  const script = createComicScriptService({ normalizeComicPanelDirection }).parseComicScript(text)
  if (!script) throw Error('模型没有返回四个完整镜头。可以调整选段，或手动排格。')
  const quotes = Array.from(source.matchAll(/[“「『"]([^”」』"\n]+)[”」』"]/gu), (m) => m[1])
  const seen = new Set()
  const panels = []
  for (const p of script.panels) {
    const action = p.visual.replace(/^(?:远景|中景|近景|特写)[，：,、 ]*/u, '').trim()
    if (!action || seen.has(action)) continue
    seen.add(action)
    const dialogue = p.dialogue.filter((d) =>
      quotes.some((q) => q.includes(d.text.replace(/^[“「『"]|[”」』"]$/gu, ''))),
    )
    panels.push({ ...p, dialogue })
    if (panels.length === 4) break
  }
  if (panels.length !== 4) throw Error('模型给出的镜头有重复。可以换一段，或自己排格。')
  return { ...script, panels }
}

export function draftPage(bookId, { title, card, passage, photo, reference, shots, script } = {}) {
  const page = repository().createComicPage({
    projectId: bookId,
    title: script?.title || title || card?.name || passage?.name || '新画页',
    ...(script && {
      styleBible: script.styleBible,
      visualBible: script.visualBible,
      pagePurpose: script.pagePurpose,
    }),
    ...comicFrames(2, shots),
  })
  const panelId = page.panels[0].id
  const row = { ...makeEntry('comic', { ...page, links: [] }, bookId), cursor: { panelId } }
  for (const p of shots ? page.panels : [page.panels[0]])
    for (const ref of [card, passage]) markLink(row.value, p.id, ref)
  if (photo) attachImage(row, panelId, photo, reference)
  return row
}

function materialize(page) {
  const projectId = page.projectId
  const links = page.links
  const byEntry = new Map(
    links.filter((l) => l.refType === 'worldbook-entry' && l.kind).map((l) => [l.refId, l]),
  )
  const visualBibleRefs = Array.from(byEntry.values(), (l) => ({
    kind: l.kind,
    refId: l.refId,
    revision: l.version,
    note: l.name,
  }))
  const panels = page.panels.map((p, i) => ({
    ...p,
    order: i + 1,
    continuityRefs: links.filter((l) => l.panelId === p.id).map((l) => ({ ...l, projectId })),
  }))
  return { ...page, panels, visualBibleRefs, sourceRefs: panels.flatMap((p) => p.continuityRefs) }
}

const stale = () => Error('画页已在其他窗口改动，请重开后核对。')
export function writePage(row, expected, originals) {
  return library.editComic(async (tx) => {
    const book = (await tx.read(keyFor('book', row.bookId)))?.value
    if (!book) throw Error('作品已删除。')
    const old = await tx.read(row.key)
    if ((old?.value?.revision ?? null) !== expected) throw stale()
    for (const photo of row.photos) {
      if (!originals?.has(photo.hash) && !(await tx.referenced(photo.hash)))
        throw Error('原图已移除，请重新选图。')
    }
    const repo = repository(old?.value)
    const value = repo.saveComicPage({ ...materialize(row.value), revision: (expected || 0) + 1 })
    return tx.save({ ...row, opened: Date.now(), value: { ...value, links: row.value.links } }, old)
  }, originals)
}

export async function comicItems(bookId) {
  return (await library.list())
    .filter((h) => h.kind === 'comic' && h.bookId === bookId)
    .sort((a, b) => b.opened - a.opened)
}
export function bookPictures(bookId) {
  return library.snapshot(async (tx) => {
    const refs = new Map()
    for (const h of await tx.list()) {
      if ((h.bookId !== bookId && h.ideaBookId !== bookId) || !h.images?.length) continue
      for (const photo of (await tx.read(h.key)).photos) refs.set(photo.hash, photoReference(photo))
    }
    return Array.from(refs.values())
  })
}
export function checkPassage(row, link) {
  if (!row || row.id !== link.refId) return false
  return (
    row.value.content.slice(link.start, link.end) === link.excerpt &&
    (row.value.revision === link.version ||
      row.value.content.indexOf(link.excerpt) === row.value.content.lastIndexOf(link.excerpt))
  )
}
