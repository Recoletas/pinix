import { diffArrays } from 'diff'
import {
  createWritingDocument,
  getNodePlainText,
  getWritingDocumentMarkdown,
  getWritingDocumentNodes,
} from './writingDocumentSchema'

// A textarea owns its exact source, including blank lines and literal narrative directives.
function parseSource(source) {
  const doc = createWritingDocument(source)
  if (getWritingDocumentMarkdown(doc) !== source) {
    const literal = createWritingDocument('')
    const node = literal.content[0].content[0]
    Object.assign(node.attrs, { originalText: source, rawMarkdown: source })
    node.content = source ? [{ type: 'text', text: source }] : []
    return literal
  }
  // Plain TXT uses a single line break between paragraphs. Leave Markdown blocks intact.
  for (const unit of doc.content) {
    unit.content = unit.content.flatMap((node) => {
      const { rawMarkdown, originalText, leadingMarkdown } = node.attrs
      if (
        node.attrs.kind !== 'prose' ||
        !/\n./.test(rawMarkdown) ||
        rawMarkdown.replace(/\n$/, '') !== originalText.replace(/\n$/, '')
      )
        return [node]
      const lines = rawMarkdown.split('\n')
      if (!lines.at(-1)) {
        lines.pop()
        lines[lines.length - 1] += '\n'
      }
      return lines.map((text, index) => ({
        ...node,
        attrs: {
          ...node.attrs,
          leadingMarkdown: index ? '\n' : leadingMarkdown,
          nodeId: index ? crypto.randomUUID() : node.attrs.nodeId,
          rawMarkdown: text,
          originalText: text,
        },
        content: text ? [{ type: 'text', text }] : [],
      }))
    })
  }
  return doc
}

export function manuscriptParagraphs(document) {
  let end = 0
  return getWritingDocumentNodes(document).map(({ unit, node }) => {
    const raw = getWritingDocumentMarkdown({ content: [{ content: [node] }] })
    end += raw.length
    const source = raw.slice((node.attrs.leadingMarkdown || '').length).replace(/\n+$/, '')
    return { unit, node, source, start: end - raw.length + (node.attrs.leadingMarkdown || '').length, end }
  })
}

// Positions from an earlier revision cannot disambiguate repeated text.
export function uniqueExcerpt({ content, revision }, excerpt) {
  if (!excerpt) return
  const start = content.indexOf(excerpt)
  if (start >= 0 && start === content.lastIndexOf(excerpt))
    return { start, end: start + excerpt.length, revision }
}

// F's TXT layout keeps ideographic indentation outside the editable paragraph.
function keepIndentation(document) {
  for (const { node } of getWritingDocumentNodes(document)) {
    if (node.type !== 'paragraph') continue
    const indent = node.attrs.rawMarkdown.match(/^\u3000+/u)?.[0]
    const first = node.content?.[0]
    if (!indent || !first?.text?.startsWith(indent)) continue
    node.attrs.leadingMarkdown += indent
    node.attrs.rawMarkdown = node.attrs.rawMarkdown.slice(indent.length)
    first.text = first.text.slice(indent.length)
    if (!first.text) node.content.shift()
    node.attrs.originalText = getNodePlainText(node)
  }
}

// The pre-edit selection disambiguates identical adjacent paragraphs when one is deleted.
function pairNodes(before, after, offset = Infinity) {
  const matches = new Map()
  let start = 0,
    oldEnd = before.length,
    newEnd = after.length
  while (
    start < oldEnd &&
    start < newEnd &&
    before[start].end <= offset &&
    before[start].source === after[start].source
  ) {
    matches.set(start, before[start])
    start++
  }
  while (start < oldEnd && start < newEnd && before[oldEnd - 1].source === after[newEnd - 1].source) {
    matches.set(--newEnd, before[--oldEnd])
  }
  let a = start,
    b = start
  const sources = ({ source }) => source
  const changes = diffArrays(
    before.slice(start, oldEnd).map(sources),
    after.slice(start, newEnd).map(sources),
    { maxEditLength: 1000 },
  )
  // A whole-chapter replacement can exceed the diff budget. Keep the known runs only.
  if (!changes) return matches
  for (const part of changes) {
    if (part.removed) {
      start = a
      a += part.count
    } else if (part.added) {
      for (let i = 0; i < part.count; i++) {
        if (start < a) matches.set(b, before[start++])
        b++
      }
    } else {
      for (let i = 0; i < part.count; i++) matches.set(b++, before[a++])
      start = a
    }
  }
  return matches
}

export function documentForText(text, previous, offset) {
  if (previous && text === getWritingDocumentMarkdown(previous)) return previous
  const next = parseSource(text)
  if (!previous) return next
  if (previous.meta?.indentedTxt) keepIndentation(next)
  const before = manuscriptParagraphs(previous)
  const after = manuscriptParagraphs(next)
  const pairs = pairNodes(before, after, offset)
  const units = new Map(previous.content.map((unit) => [unit.attrs.unitId, unit]))
  const content = []
  const usedUnits = new Set()
  const retained = new Set()
  let owner
  for (const [i, entry] of after.entries()) {
    const match = pairs.get(i)
    let node = entry.node
    // A different referenced asset starts a new node. Editing its caption keeps the old reference.
    const prior = match?.node.attrs.mediaAssetId === node.attrs.mediaAssetId ? match : null
    if (prior) {
      if (prior.source === entry.source) {
        const { leadingMarkdown, rawMarkdown } = node.attrs
        node = {
          ...prior.node,
          attrs: {
            ...prior.node.attrs,
            leadingMarkdown,
            rawMarkdown,
            originalText: getNodePlainText(prior.node),
          },
        }
      } else {
        node.attrs.nodeId = prior.node.attrs.nodeId
        node.attrs.nodeRevision = (prior.node.attrs.nodeRevision || 0) + 1
        if (prior.node.attrs.sourceRefs?.length) node.attrs.sourceRefs = prior.node.attrs.sourceRefs
      }
      retained.add(node.attrs.nodeId)
    } else node.attrs.nodeId = crypto.randomUUID()
    const continuesPassage =
      owner && ['passage', 'scene'].includes(owner.attrs.kind) && entry.unit.attrs.kind === 'passage'
    const unit = prior?.unit || (continuesPassage ? owner : entry.unit)
    if (owner !== unit) {
      owner = unit
      const attrs = { ...unit.attrs }
      if (!prior || usedUnits.has(attrs.unitId)) attrs.unitId = crypto.randomUUID()
      usedUnits.add(attrs.unitId)
      content.push({ ...unit, attrs, content: [] })
    }
    content.at(-1).content.push(node)
  }
  for (const unit of content) {
    const old = units.get(unit.attrs.unitId)
    if (
      old &&
      (old.content.length !== unit.content.length ||
        old.content.some(
          (node, index) =>
            node.attrs.nodeId !== unit.content[index].attrs.nodeId ||
            node.attrs.nodeRevision !== unit.content[index].attrs.nodeRevision,
        ))
    )
      unit.attrs.unitRevision = (unit.attrs.unitRevision || 0) + 1
  }
  const detached = before
    .filter(
      ({ node, unit }) =>
        !retained.has(node.attrs.nodeId) &&
        (unit.attrs.sceneId || unit.attrs.originRefs?.length || node.attrs.sourceRefs?.length),
    )
    .map(({ node, unit }) => ({
      nodeId: node.attrs.nodeId,
      sourceRefs: node.attrs.sourceRefs,
      ...unit.attrs,
      revision: previous.revision,
    }))
  const meta = {
    ...previous.meta,
    ...next.meta,
    importedAt: previous.meta?.importedAt || next.meta.importedAt,
  }
  if (detached.length) meta.detachedReferences = [...(previous.meta?.detachedReferences || []), ...detached]
  return { ...next, content, meta, revision: (previous.revision || 0) + 1 }
}
