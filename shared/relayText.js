import { diff3Merge } from 'node-diff3'
import { diffLines } from 'diff'
import {
  getWritingDocumentMarkdown as markdown,
  validateWritingDocument,
} from '@pinax/core/narrative/writingDocumentSchema'

const raw = (node) => markdown({ content: [{ content: [node] }] })

// This is the complete wire projection. Never spread a book, chapter or document here.
export function relayText(bookTitle, title, body, document) {
  if (!title?.trim() || title.trim().length > 120 || /[\r\n]/.test(title))
    throw Error('请填写一行不超过 120 字的章名。')
  if (body.length > 500000) throw Error('单章超过 50 万字符，请先分章。')
  const units =
    document && markdown(document) === body
      ? document.content.map((unit) => ({
          id: unit.attrs.unitId,
          nodes: unit.content.map((node) => [node.attrs.nodeId, raw(node).length]),
        }))
      : []
  if (!units.length) units.push({ id: crypto.randomUUID(), nodes: [[crypto.randomUUID(), body.length]] })
  return { bookTitle, title: title.trim(), body, units }
}

// Only adopt incoming identities on initial import when every segment can
// be accounted for. Later edits reconcile against the receiver's own anchors.
export function identifyImport(document, payload) {
  const nodes = document.content.flatMap((unit) => unit.content)
  const positions = payload.units.flatMap((unit) => unit.nodes)
  if (nodes.length !== positions.length || nodes.some((node, i) => raw(node).length !== positions[i][1]))
    return document
  let index = 0
  const content = payload.units.map((unit, i) => {
    const base = document.content[i] || document.content[0]
    return {
      ...base,
      attrs: { ...base.attrs, unitId: unit.id },
      content: unit.nodes.map(([nodeId]) => {
        const node = nodes[index++]
        return { ...node, attrs: { ...node.attrs, nodeId } }
      }),
    }
  })
  const identified = { ...document, content }
  return validateWritingDocument(identified).valid && markdown(identified) === payload.body
    ? identified
    : document
}

export const sameText = (a, b) => a?.title === b?.title && a?.body === b?.body
const lines = (text) => text.match(/[^\n]*\n|[^\n]+$/g) || []
function conflicts(field, here, base, there) {
  if (here === base || here === there) return [{ text: there }]
  if (there === base) return [{ text: here }]
  if (field === 'title' || base === undefined) return [{ field, here, base, there }]
  return diff3Merge(lines(here), lines(base), lines(there)).map(({ ok, conflict }) => {
    if (ok) return { text: ok.join('') }
    const { a, o, b } = conflict
    // diff3 joins adjacent edits into one hunk. With an unchanged paragraph
    // opposite each edit we can retain both contributions, even in flat TXT.
    if (
      a.length === o.length &&
      b.length === o.length &&
      o.every((line, i) => line === a[i] || line === b[i] || a[i] === b[i])
    )
      return { text: o.map((line, i) => (line === a[i] ? b[i] : a[i])).join('') }
    return { field, here: a.join(''), base: o.join(''), there: b.join('') }
  })
}
export function compareText(local, base, incoming) {
  const parts = {}
  const choices = []
  for (const field of ['title', 'body']) {
    parts[field] = local
      ? conflicts(field, local[field], base?.[field], incoming[field])
      : [{ text: incoming[field] }]
    for (const part of parts[field])
      if (part.field) {
        part.choice = ''
        choices.push(part)
      }
  }
  return { parts, choices }
}

export function resolvedText({ parts, choices }, incoming) {
  if (choices.some((part) => !part.choice)) return null
  const read = (part) => {
    if (!part.field) return part.text
    if (part.choice !== 'both') return part[part.choice]
    return part.here + (part.here.endsWith('\n') ? '' : '\n') + part.there
  }
  const title = parts.title.map(read).join('')
  const body = parts.body.map(read).join('')
  return { title, body, bookTitle: incoming.bookTitle, units: body === incoming.body ? incoming.units : [] }
}

export function changeExcerpt(before, after) {
  if (!before) return [{ added: true, value: after.body.slice(0, 200) }]
  const changes = diffLines(before.body, after.body, { maxEditLength: 2000 })
  const rows = changes?.filter((c) => c.added || c.removed) || [
    { removed: true, value: before.body },
    { added: true, value: after.body },
  ]
  if (before.title !== after.title)
    rows.unshift({ removed: true, value: before.title }, { added: true, value: after.title })
  return rows
}
