import { sha256HexOfText } from '@pinax/core/domain/contentHash'

export const identity = (book, id) => 'px-' + sha256HexOfText(JSON.stringify([book.id, id])).slice(0, 32)

export const publicKinds = {
  character: 'person',
  location: 'place',
  event: 'event',
  organization: 'concept',
  item: 'concept',
  rule: 'concept',
}

export function manuscript(row, raw) {
  const text = raw.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n')
  const first = text.split('\n', 1)[0]
  const body =
    first.replace(/^#{1,4}\s+/u, '').trim() === row.title.trim() ? text.slice(first.length + 1) : text
  return body
    .replace(/<!--[\s\S]*?(?:-->|$)/gu, '')
    .replace(/^---\n[\s\S]*?\n---\n/u, '')
    .replace(/!?\[([^\]\n]*)\]\((?:pinax-media|file|pinax):[^)\n]*\)/giu, '$1')
}
