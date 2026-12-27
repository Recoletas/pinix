function escapedLiteral(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Bound the browser's work when only the first few hits will be shown.
export function* scanLiteral(source, query, { matchCase = false } = {}) {
  if (!source || !query) return
  const expression = new RegExp(escapedLiteral(query), matchCase ? 'gu' : 'giu')
  for (const match of String(source).matchAll(expression)) {
    yield { start: match.index, end: match.index + match[0].length, text: match[0] }
  }
}

export function literalMatches(source, query) {
  return Array.from(scanLiteral(source, query))
}

export function excerptFor(source, start, end) {
  const from = Math.max(0, start - 46)
  const to = Math.min(source.length, end + 72)
  return {
    excerpt: `${from > 0 ? '…' : ''}${source.slice(from, to)}${to < source.length ? '…' : ''}`,
    excerptMatchStart: start - from + (from > 0 ? 1 : 0),
    excerptMatchEnd: end - from + (from > 0 ? 1 : 0),
  }
}
