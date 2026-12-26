// A block can cover dozens of screens. Only count complete rows of glyphs
// inside the actual scrollport, even for indented text and variable fonts.
export function glyphOffset(node, edge, bottom = false) {
  const range = new Range()
  let lo = 0,
    hi = node.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    range.setStart(node, mid)
    range.setEnd(node, mid + 1)
    const box = range.getBoundingClientRect()
    if (bottom ? box.bottom <= edge : box.top < edge) lo = mid + 1
    else hi = mid
  }
  return lo
}

// A published paragraph can contain linked names. A change of display mode
// can recreate those spans, so remember a character index, never a DOM node.
function locate(line, visit) {
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest('button')) continue
    const index = visit(node, offset)
    if (index >= 0 && index < node.length) {
      const range = new Range()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      return { offset: offset + index, top: range.getBoundingClientRect().top }
    }
    offset += node.length
  }
}

export function holdReadingLine(paragraphs) {
  if (window.scrollY < 1) return
  const edge = document.querySelector('.reading-bar')?.getBoundingClientRect().bottom || 0
  for (const line of paragraphs.values()) {
    const box = line.getBoundingClientRect()
    if (box.bottom <= edge) continue
    if (box.top > innerHeight) break
    const anchor = locate(line, (node) => glyphOffset(node, edge))
    if (!anchor) continue
    return () => {
      const next = locate(line, (_, start) => anchor.offset - start)
      if (next) window.scrollBy({ top: next.top - anchor.top, behavior: 'instant' })
    }
  }
}
