import { createPinia, defineStore, disposePinia, getActivePinia, setActivePinia } from 'pinia'
import { createWorldbookStateModule } from '@pinax/core/worldbook/worldbookState'
import { WORLD_ENTRY_TYPES } from '@pinax/core/domain/worldObjectTypes'
import { upsertSceneAnchor } from '../agents/authoring/authoringSceneAnchors'
import { library, chapterKey, worldKey, keyFor } from './privateLibrary'
import { photoReference } from './privatePictures'
import { locatePassage, worldPosition, scopeFor } from './worldPassages'
import { MAX_AUTHORING_PRESENT_CHARACTERS, sceneStoryAt } from '../../../shared/sceneAnchors'
import { effectiveEvents, eventClock } from '@pinax/core/memory/ledger/knowledgeReplay'
import { normalizeStoryClock } from '@pinax/core/memory/ledger/storyClock'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { recordKnowledgeEvent } from '../memory/ledger/knowledgeLedger'

export const types = {
  character: '人物',
  location: '地点',
  organization: '组织',
  event: '事件',
  item: '物品',
  rule: '规则',
}
const stale = () => Error('本章或设定已更新，请重新打开核对。')

// The Core actions write a private staging area. Only the owning book's Dexie
// transaction commits it, without changing the app's active world or browser keys.
function worldActions(value) {
  const prefix = 'worldbook_'
  const staged = new Map([[prefix + value.id, value]])
  return createWorldbookStateModule({
    WORLDBOOK_KEY_PREFIX: prefix,
    WORLDBOOKS_INDEX_KEY: 'worldbooks_index',
    ACTIVE_WORLDBOOK_ID_KEY: 'active_worldbook_id',
    getItem: (key) => staged.get(key),
    setItem: (key, data) => {
      staged.set(key, data)
      return true
    },
    removeItem: (key) => staged.delete(key),
  })
}

async function mutate(row, id, fields) {
  const binding = worldActions(row.value)
  const previous = getActivePinia()
  const pinia = createPinia()
  try {
    const store = defineStore('private-world', binding.options)(pinia)
    const snapshot = binding.readWorldbookSnapshot(row.id)
    store.publishPersistedWorldbook(snapshot)
    const changed = id ? await store.updateEntry(row.id, id, fields) : await store.addEntry(row.id, fields)
    const value = JSON.parse(JSON.stringify(store.activeWorldbook))
    delete value.entriesMap
    row.value = value
    return changed.id
  } finally {
    disposePinia(pinia)
    setActivePinia(previous)
  }
}

export async function readTarget(tx, target, { priorText = false } = {}) {
  const { bookId, chapterId, chapterRevision, worldbookId, worldRevision, bookRevision } = target
  const book = (await tx.read(keyFor('book', bookId)))?.value
  const chapter = await tx.read(chapterKey(bookId, chapterId))
  const world = book?.worldbookId && (await tx.read(worldKey(bookId, book.worldbookId)))
  if (
    !chapter?.value ||
    (!priorText && chapter.value.revision !== chapterRevision) ||
    !book?.chapterIds.includes(chapterId) ||
    (bookRevision !== undefined &&
      (book.revision !== bookRevision ||
        (book.worldbookId && book.worldbookId !== worldbookId) ||
        (world?.value?.revision || 0) !== worldRevision))
  )
    throw stale()
  return { book, chapter, world }
}

export function entryDetails(entry) {
  return [
    { label: '外观', text: entry.appearance },
    {
      label: '作者私注',
      text: [entry.author_notes, entry.kernelStatus === 'provisional' && entry.content]
        .filter(Boolean)
        .join('\n'),
    },
    {
      label: '已确认事实',
      text: entry.kernelStatus !== 'provisional' && entry.content,
      authority: 'fact',
    },
    { label: '世界内说法', text: entry.in_universe_notes, authority: 'rumor' },
    { label: '待定问题', text: entry.open_questions },
  ]
}

function worldEntries(world) {
  return world?.value
    ? worldActions(world.value)
        .readWorldbookSnapshot(world.id)
        .entries.filter((e) => e.kernelStatus !== 'deprecated')
        .map((e) => ({
          ...e,
          author_notes: e.kernelSections?.author_notes ?? e.author_notes,
          open_questions: e.kernelSections?.open_questions ?? e.open_questions,
          in_universe_notes: e.kernelSections?.in_universe_notes ?? e.in_universe_notes,
        }))
    : []
}

export function newArchive(title) {
  if (!title.trim()) throw Error('请填写世界名称。')
  return {
    title: title.trim(), entries: [],
    target: {
      scope: 'book', createTitle: title.trim(), bookId: crypto.randomUUID(), bookRevision: 1,
      worldbookId: crypto.randomUUID(), worldRevision: 0,
    },
  }
}
export function openArchive(bookId) {
  return library.inspectWorld(async tx => {
    const book = (await tx.read(keyFor('book', bookId)))?.value
    if (!book) throw Error('这部作品已移除。')
    const id = book.worldbookId || crypto.randomUUID()
    const world = book.worldbookId && await tx.read(worldKey(bookId, id))
    if (!book.chapterIds.length && !world?.value) throw Error('找不到这部作品的私人档案。')
    const heads = await tx.list()
    return {
      title: book.title,
      entries: worldEntries(world),
      photos: world?.photos || [],
      target: { scope: 'book', bookId, bookRevision: book.revision, worldbookId: id, worldRevision: world?.value?.revision || 0 },
      chapters: heads.filter(h => h.kind === 'chapter' && h.bookId === bookId),
      notes: heads.filter(h => h.kind === 'note'),
    }
  })
}

export function openWorld(row, selection) {
  const base = { bookId: row.bookId, chapterId: row.id, chapterRevision: row.value.revision }
  return library.inspectWorld(async (tx) => {
    const { book, chapter, world } = await readTarget(tx, base)
    const id = book.worldbookId || crypto.randomUUID()
    const entries = worldEntries(world)
    const ctx = await worldPosition(tx, book, chapter.value, id, selection)
    const target = {
      ...base,
      worldbookId: id,
      worldRevision: world?.value?.revision || 0,
      bookRevision: book.revision,
    }
    return {
      ctx,
      target,
      entries,
      photos: world?.photos || [],
      title: book.title,
      visualSource: book.visualSource,
    }
  })
}

export function jumpToSource(target, anchor) {
  return library.inspectWorld(async (tx) => {
    const { book, chapter: origin } = await readTarget(tx, target)
    if (anchor.bookId !== book.id || !book.chapterIds.includes(anchor.chapterId)) throw stale()
    const chapter = await tx.read(chapterKey(book.id, anchor.chapterId))
    if (chapter?.value) {
      const from = scopeFor(book, origin.value, target.worldbookId)
      const to = scopeFor(book, chapter.value, target.worldbookId)
      if (from.branchId !== to.branchId || from.sessionId !== to.sessionId)
        throw Error('这段原文在另一条故事分支。')
    }
    const match = locatePassage(chapter?.value, anchor)
    if (!match) throw Error('这段原文已改动，无法准确定位。')
    return { chapter, match }
  })
}

export function saveCard({ target, ctx, entries }, { id, type, name, aliases, notes, appearance, questions }, note) {
  if (!Object.hasOwn(types, type) || !name.trim()) throw Error('请填写名称和类型。')
  const keys = [...new Set([name.trim(), ...aliases.map((s) => s.trim()).filter(Boolean)])]
  const fields = {
    name: keys[0],
    keys,
    aliases: keys.slice(1),
    ...(appearance !== undefined && { appearance: appearance.trim() }),
    kernelSections: {
      ...entries.find((e) => e.id === id)?.kernelSections,
      author_notes: notes.trim(),
      ...(questions !== undefined && { open_questions: questions.trim() }),
    },
  }
  if (!id)
    Object.assign(fields, {
      type,
      kernelType: WORLD_ENTRY_TYPES[type],
      kernelStatus: 'provisional',
      content: '',
      ...(ctx?.passage?.manuscriptAnchor && { privateSource: ctx.passage.manuscriptAnchor }),
    })
  return library.editWorld(target, async ({ row, tx }) => {
    if (note && !id) {
      const original = await tx.read(keyFor('note', note.id))
      if (!original?.value || original.value.revision !== note.value.revision)
        throw Error('速记已修改或移除，请重新打开速记。')
      const source = { id: note.id, revision: note.value.revision }
      fields.metadata = { pinixNote: source }
    }
    return mutate(row, id, fields)
  })
}

export function addNote({ target }, entry, kind, text) {
  if (!['author_notes', 'open_questions'].includes(kind) || !text.trim()) throw Error('请填写内容。')
  return library.editWorld(target, ({ row }) =>
    mutate(row, entry.id, {
      kernelSections: {
        ...entry.kernelSections,
        [kind]: [entry[kind], text.trim()].filter(Boolean).join('\n'),
      },
    }),
  )
}

export function setReference({ target }, entry, hash) {
  return library.editWorld(target, async ({ row, chapter }) => {
    const photos = new Map([...row.photos, ...chapter.photos].map((photo) => [photo.hash, photo]))
    if (hash && !photos.has(hash)) throw Error('参考图已移除。')
    await mutate(row, entry.id, { referenceHash: hash })
    const used = new Set(row.value.entries.map((e) => e.referenceHash).filter(Boolean))
    row.photos = [...photos.values()].filter((photo) => used.has(photo.hash)).map(photoReference)
  })
}

// Same split as the desktop writing unit editor, only at a paragraph boundary.
// Both sides keep every existing node, its leading whitespace and its identity.
function startScene(document, ctx) {
  const index = document.content.findIndex((unit) => unit.attrs.unitId === ctx.unitId)
  const unit = document.content[index]
  const at = unit?.content.findIndex((node) => node.attrs.nodeId === ctx.nodeId)
  if (!unit || at <= 0) throw stale()
  const attrs = { ...unit.attrs, unitRevision: (unit.attrs.unitRevision || 0) + 1 }
  const unitId = crypto.randomUUID()
  const content = document.content.slice()
  content.splice(
    index,
    1,
    { ...unit, attrs, content: unit.content.slice(0, at) },
    { ...unit, attrs: { ...attrs, unitId }, content: unit.content.slice(at) },
  )
  return {
    unitId,
    editorDocument: {
      ...document,
      content,
      revision: (document.revision || 0) + 1,
      updatedAt: new Date().toISOString(),
    },
  }
}

// Re-date only observations whose exact source is still present within the
// affected scene. A separately timed observation keeps its own chronology.
async function sceneObservations(db, { ctx, target }) {
  const chapter = ctx.order.find((ch) => ch.chapterId === target.chapterId)
  const boundaries = new Set(chapter.scenes.map((scene) => scene.unitId))
  const first = ctx.paragraphs.findIndex((p) => p.unit.attrs.unitId === ctx.unitId)
  const nodes = new Map()
  for (const p of ctx.paragraphs.slice(first)) {
    const id = p.unit.attrs.unitId
    if (id !== ctx.unitId && boundaries.has(id)) break
    nodes.set(p.node.attrs.nodeId, p)
  }
  const clock = normalizeStoryClock(ctx.storyClock)
  const events = await db.knowledgeEvents.where('scopeKey').equals(ctx.scopeKey).toArray()
  return effectiveEvents(events).filter((event) => {
    const anchor = event.passage?.manuscriptAnchor
    const node = nodes.get(anchor?.nodeId)
    const date = eventClock(event)
    return (
      event.kind === 'known' &&
      (event.storyAt == null || event.storyAt === ctx.storyAt) &&
      date.timelineId === clock.timelineId &&
      date.eraId === clock.eraId &&
      node &&
      anchor.chapterId === target.chapterId &&
      anchor.bookId === target.bookId &&
      anchor.nodeHash === sha256HexOfText(node.source)
    )
  })
}

export function sceneTimes(world) {
  return library.inspectWorld(async (tx) => {
    await readTarget(tx, world.target)
    return (await sceneObservations(tx.db, world)).map(({ id, storyAt, passage }) => ({
      id,
      storyAt,
      nodeId: passage.manuscriptAnchor.nodeId,
    }))
  })
}

export function affectedTimes(ctx, observations, { split, storyAt }) {
  const point = sceneStoryAt(storyAt)
  if (point === null) return []
  const at = ctx.paragraphs.findIndex((p) => p.node.attrs.nodeId === ctx.nodeId)
  const later = split && new Set(ctx.paragraphs.slice(at).map((p) => p.node.attrs.nodeId))
  return observations.filter((item) => item.storyAt !== point && (!split || later.has(item.nodeId)))
}

async function correctTimes(db, world, form) {
  const events = await sceneObservations(db, world)
  const rows = events.map((event) => ({ ...event, nodeId: event.passage.manuscriptAnchor.nodeId }))
  for (const event of affectedTimes(world.ctx, rows, form)) {
    const result = await recordKnowledgeEvent(db, {
      scope: world.ctx.scope,
      commandId: crypto.randomUUID(),
      supersedesEventId: event.id,
      actorKey: event.actorKey,
      actorLabel: event.actorLabel,
      channel: event.channel,
      claimId: event.claimId,
      factVersionId: event.factVersionId,
      sourceRef: event.sourceRef,
      storyAt: sceneStoryAt(form.storyAt),
      reason: '与所在场景的故事时序对齐',
    })
    if (!result.ok) throw Error('见闻的先后顺序有冲突，场景和见闻均未更改。')
  }
}

export function saveScene(world, form) {
  const { target, ctx } = world
  const { storyAt, locationId, presentCharacterIds, split } = form
  return library.editWorld(target, async ({ tx, chapter }) => {
    if (presentCharacterIds.length > MAX_AUTHORING_PRESENT_CHARACTERS)
      throw Error('一个场景最多标记 ' + MAX_AUTHORING_PRESENT_CHARACTERS + ' 位在场人物。')
    const { anchor } = ctx
    const { unitId, editorDocument } = split
      ? startScene(chapter.value.editorDocument, ctx)
      : { unitId: ctx.unitId, editorDocument: chapter.value.editorDocument }
    const time = { ...(split ? { storyClock: ctx.storyClock } : anchor?.time), storyAt }
    const result = upsertSceneAnchor({
      anchors: chapter.value.sceneAnchors,
      anchor: {
        ...(!split && anchor),
        id: anchor?.unitId === unitId ? anchor.id : '',
        unitId,
        worldbookId: target.worldbookId,
        time,
        locationId,
        presentCharacterIds,
        castMode: 'manual',
      },
      expectedDocumentRevision: target.chapterRevision,
      liveDocumentRevision: chapter.value.revision,
    })
    if (!result.ok) throw Error('故事时间请用整数表示，暂未确定可留空。')
    if (form.alignTimes && sceneStoryAt(storyAt) !== null) await correctTimes(tx.db, world, form)
    const value = {
      ...chapter.value,
      editorDocument,
      sceneAnchors: result.anchors,
      revision: target.chapterRevision + 1,
      updatedAt: new Date().toISOString(),
    }
    return tx.save({ ...chapter, value }, chapter)
  })
}
