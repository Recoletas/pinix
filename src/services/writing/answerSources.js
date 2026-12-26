import { chapterKey, library } from './privateLibrary'

// One question owns its own R numbers. Only a successful tool receipt can
// provide a destination. Text such as "R2" in a model answer is never a link.
export function answerSources(question, { records, passages }) {
  const terms = new Map()
  for (const record of records) {
    if (!record.ok) continue
    for (const { term, hits } of record.terms || []) {
      if (!hits.length) continue
      if (!terms.has(term)) terms.set(term, new Map())
      for (const { id, match } of hits) {
        const source = passages[Number(id.slice(1)) - 1]
        if (source) terms.get(term).set(id, { ...source, id, match })
      }
    }
  }
  const compare = /对[读照比]|比较|区别|一样|哪[个种]|分别|还是|抑或|差别|一致|不同|相同|两种/u.test(question)
  const requested = [...terms.keys()].filter((term) => question.includes(term))
  requested.sort((a, b) => question.indexOf(a) - question.indexOf(b) || b.length - a.length)
  const chosen = new Set()
  const groups = []
  for (const term of requested.length ? requested : terms.keys()) {
    const hits = [...terms.get(term).values()].filter((hit) => !chosen.has(hit.id))
    if (!hits.length) continue
    for (const hit of hits) chosen.add(hit.id)
    groups.push({ term, hits })
    if (!compare || groups.length === 2) break
  }
  return groups
}

// One short-lived view follows the answer between the dock and discussion.
// Only the message text and usage are written to the conversation.
export function answerView(groups) {
  return {
    positions: groups.map(() => 0),
    active: '',
    plain: false,
    toggle() { this.plain = !this.plain },
    next(i) { this.positions[i] = (this.positions[i] + 1) % groups[i].hits.length },
    select(id) {
      this.active = id
      groups.forEach(({ hits }, i) => {
        const at = hits.findIndex(hit => hit.id === id)
        if (at >= 0) this.positions[i] = at
      })
    },
  }
}

export function answerLines({ groups, view }) {
  return groups.map(({ hits }, i) => {
    const index = view.positions[i]
    const { chapter, id, match } = hits[index]
    const { start, end, excerpt } = match
    const offset = start - match.from + match.lead
    const tail = offset + end - start
    return {
      title: chapter,
      before: excerpt.slice(0, offset),
      word: excerpt.slice(offset, tail),
      after: excerpt.slice(tail),
      id,
      match,
      index,
      size: hits.length,
    }
  })
}

export async function sourcesCurrent(bookId, lookup) {
  const revisions = new Map(lookup.passages.map(({ match: m }) => [m.chapterId, m.revision]))
  return library.snapshot(async ({ read }) => {
    for (const [id, revision] of revisions) {
      const row = await read(chapterKey(bookId, id))
      if (!row?.value || row.value.revision !== revision) return false
    }
    return true
  })
}
