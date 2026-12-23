function escapedLiteral(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function literalMatches(source, query) {
  if (!source || !query) return []
  const expression = new RegExp(escapedLiteral(query), 'giu')
  return [...String(source).matchAll(expression)].map((match) => ({
    start: Number(match.index),
    end: Number(match.index) + String(match[0]).length,
    text: String(match[0]),
  }))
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
