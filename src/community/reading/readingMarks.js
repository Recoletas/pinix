import { candidates, visibleClues } from '../../services/reading/readingClues'
import { sessionScope } from '../shell/runtime/scope'

// Do not split the reader's text nodes. Selection, saved positions and reading
// offsets still refer to the same DOM text, including on Android.
function ranges(view, from, to) {
  const spans = []
  for (const row of view.children) {
    const base = +row.dataset.offset
    if (base >= to) break
    const node = row.firstChild
    if (!node || base + node.length <= from) continue
    const span = new Range()
    span.setStart(node, Math.max(0, from - base))
    span.setEnd(node, Math.min(to - base, node.length))
    spans.push(span)
  }
  return spans
}

export function showSource(view, hit) {
  if (!CSS.highlights) return
  if (hit) CSS.highlights.set('pinix-source', new window.Highlight(...ranges(view, hit.offset, hit.end)))
  else CSS.highlights.delete('pinix-source')
}

export function markNames(view, [from, to], book) {
  if (!CSS.highlights) return
  const spans = ranges(view, from, to).filter((r) => !r.startContainer.parentElement.dataset.heading)
  const names = new Map()
  for (const range of spans)
    candidates(range.toString(), (name, kind, score) => {
      if (score > 1 && names.get(name) !== 'person') names.set(name, kind)
    })
  for (const c of visibleClues(book, to, sessionScope()).values()) {
    if (c.kind === 'hidden') names.delete(c.name)
    else names.set(c.name, c.kind)
  }
  const marks = new window.Highlight()
  const people = new window.Highlight()
  for (const range of spans) {
    const line = range.toString()
    for (const [word, kind] of names) {
      for (let i = line.indexOf(word); i >= 0; i = line.indexOf(word, i + word.length)) {
        const match = range.cloneRange()
        match.setStart(range.startContainer, range.startOffset + i)
        match.setEnd(range.startContainer, range.startOffset + i + word.length)
        marks.add(match)
        if (kind === 'person') people.add(match)
      }
    }
  }
  CSS.highlights.set('pinix-name', marks)
  CSS.highlights.set('pinix-person', people)
}

export function clearNames() {
  CSS.highlights?.delete('pinix-name')
  CSS.highlights?.delete('pinix-person')
}

export function tappedName({ clientX: x, clientY: y }) {
  for (const mark of CSS.highlights?.get('pinix-name') || []) {
    for (const box of mark.getClientRects()) {
      if (box.left <= x && x <= box.right && box.top <= y && y <= box.bottom) {
        return {
          quote: mark.toString(),
          end: +mark.endContainer.parentNode.dataset.offset + mark.endOffset,
        }
      }
    }
  }
}
