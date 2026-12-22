import { indexEdition } from '@pinax/core/memory/ledger/manuscriptEdition'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { keyMatches } from '@pinax/core/domain/worldbookContextBuilder'
import { normalizeScopeRef, encodeScopeKey } from '@pinax/core/memory/ledger/ledgerContract'
import { resolveActiveSceneAnchor, orderedScenes } from '../agents/authoring/authoringSceneAnchors'
import { getNodePlainText } from './writingDocumentSchema'
import { manuscriptParagraphs } from './manuscriptText'
import { chapterKey } from './privateLibrary'

export function scopeFor(book, chapter, worldbookId) {
  const branchId = chapter.branchId || book.branchId
  const sessionId = chapter.sessionId || book.sessionId
  const result = normalizeScopeRef(
    branchId || sessionId
      ? { domain: 'session', bookId: book.id, worldbookId, sessionId, branchId }
      : { domain: 'book', bookId: book.id },
  )
  if (!result.ok) throw Error('缺少分支或会话编号，无法核对这段见闻。')
  return result.scope
}

const unitText = (unit) => unit.content.map(getNodePlainText).join('\n')
const rangeAt = (paragraphs, offset) => paragraphs.find((p) => p.end > offset) || paragraphs.at(-1)

export async function worldPosition(tx, book, chapter, worldbookId, selection) {
  const scope = scopeFor(book, chapter, worldbookId)
  const heads = new Map(
    (await tx.list()).filter((h) => h.kind === 'chapter' && h.bookId === book.id).map((h) => [h.id, h]),
  )
  const order = book.chapterIds.map((id) => {
    const head = heads.get(id)
    if (!head) throw Error('章节目录有变动，请重新打开。')
    const same =
      (head.branchId || book.branchId || null) === scope.branchId &&
      (head.sessionId || book.sessionId || null) === scope.sessionId
    return {
      chapterId: id,
      title: head.title,
      units: head.units.map((unitId) => ({ unitId })),
      same,
      scenes: same ? orderedScenes(head.scenes, head.units, worldbookId) : [],
    }
  })
  const find = indexEdition(order)
  const paragraphs = manuscriptParagraphs(chapter.editorDocument)
  const active = rangeAt(paragraphs, selection.start)
  const unitId = active.unit.attrs.unitId
  const nodeId = active.node.attrs.nodeId
  const source = find(chapter.id, unitId)
  if (!source) throw Error('无法定位落笔处，请重新打开本章。')
  const { anchor } = resolveActiveSceneAnchor({
    anchors: chapter.sceneAnchors,
    unitOrder: chapter.editorDocument.content.map((unit) => unit.attrs.unitId),
    activeUnitId: unitId,
    worldbookId,
  })
  const quote = unitText(active.unit)
  const manuscriptAnchor = {
    bookId: book.id,
    chapterId: chapter.id,
    unitId,
    unitHash: sha256HexOfText(quote),
    orderRevision: source.orderRevision,
    nodeId,
    nodeHash: sha256HexOfText(active.source),
  }
  return {
    scope,
    scopeKey: encodeScopeKey(scope),
    order,
    find,
    source,
    anchor,
    passage: active.source.trim() && quote.trim() ? { manuscriptAnchor, quote } : null,
    paragraph: active.source,
    selected: chapter.content.slice(selection.start, selection.end).trim(),
    offset: selection.start - active.start,
    unitId,
    nodeId,
    paragraphs,
    canSplit: active.unit.content[0] !== active.node,
    storyAt: anchor?.time?.storyAt ?? null,
    storyClock: anchor?.time?.storyClock ?? null,
  }
}

export function locatePassage(chapter, anchor) {
  if (!chapter || chapter.id !== anchor.chapterId || chapter.bookId !== anchor.bookId) return
  const rows = manuscriptParagraphs(chapter.editorDocument)
  // A new scene can move an intact paragraph to another unit. Match its
  // stable node ID and original text before using that new position.
  const row = rows.find((p) =>
    anchor.nodeId ? p.node.attrs.nodeId === anchor.nodeId : p.unit.attrs.unitId === anchor.unitId,
  )
  if (!row) return
  if (
    anchor.nodeHash
      ? sha256HexOfText(row.source) !== anchor.nodeHash
      : anchor.unitHash && sha256HexOfText(unitText(row.unit)) !== anchor.unitHash
  )
    return
  return {
    chapterId: chapter.id,
    title: chapter.title,
    revision: chapter.revision,
    anchor,
    unitId: row.unit.attrs.unitId,
    quote: row.source,
    start: row.start,
    end: row.start + row.source.length,
  }
}

export async function witnessedPassage(tx, ctx, anchor) {
  if (!anchor || anchor.bookId !== ctx.scope.bookId) return
  if (!ctx.order.find((o) => o.chapterId === anchor.chapterId)?.same) return
  const chapter = await tx.read(chapterKey(anchor.bookId, anchor.chapterId))
  const passage = locatePassage(chapter?.value, anchor)
  if (!passage) return
  const source = ctx.find(anchor.chapterId, passage.unitId)
  if (!source || source.position > ctx.source.position) return
  if (
    source.position === ctx.source.position &&
    !anchor.nodeId &&
    ctx.paragraphs.filter((p) => p.unit.attrs.unitId === ctx.unitId).length > 1
  )
    return
  if (source.position === ctx.source.position && anchor.nodeId) {
    const i = ctx.paragraphs.findIndex((p) => p.node.attrs.nodeId === anchor.nodeId)
    if (i < 0 || i > ctx.paragraphs.findIndex((p) => p.node.attrs.nodeId === ctx.nodeId)) return
  }
  return passage
}

export function sceneLinks(ctx, entry) {
  return ctx.order.flatMap((ch) =>
    ch.scenes
      .filter(
        (s) =>
          s.locationId === entry.id || s.eventId === entry.id || s.presentCharacterIds.includes(entry.id),
      )
      .map((s) => ({
        bookId: ctx.scope.bookId,
        chapterId: ch.chapterId,
        title: ch.title,
        unitId: s.unitId,
        time: s.time.label,
      })),
  )
}

export function namesOf(entry) {
  return [
    ...new Set(
      [entry.name, ...(entry.aliases || []), ...(entry.keys || [])].filter(
        (s) => typeof s === 'string' && s.trim(),
      ),
    ),
  ]
}
export function relatedEntries(entries, ctx, search = '') {
  const term = search.trim().toLowerCase()
  const onStage = [
    ctx.anchor?.locationId,
    ctx.anchor?.viewpointCharacterId,
    ...(ctx.anchor?.presentCharacterIds || []),
  ]
  return entries
    .map((entry) => {
      const names = namesOf(entry)
      const match = term && names.find((name) => name.toLowerCase().includes(term))
      if (term && !match) return null
      let rank = onStage.includes(entry.id) ? 1 : 0,
        hit = ''
      for (const name of names) {
        const at = ctx.paragraph.lastIndexOf(name, Math.max(0, ctx.offset))
        const score =
          ctx.selected === name
            ? 5
            : keyMatches(ctx.selected, name)
              ? 4
              : at >= 0 && ctx.offset <= at + name.length
                ? 3
                : keyMatches(ctx.paragraph, name)
                  ? 2
                  : 0
        if (score > rank || (score === rank && score > 1 && name.length > hit.length)) {
          rank = score
          hit = name
        }
      }
      return { entry, rank, hit: match || hit }
    })
    .filter(Boolean)
    .sort((a, b) => b.rank - a.rank || b.hit.length - a.hit.length)
}
