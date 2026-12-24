import { createToolLoop } from '@pinax/core/agent/carrierToolLoop'
import { bookTools } from '../../../community/bookTools.mjs'
import { findInBook, readExcerpt } from './discussion'
import { checkSelection, selectedEvidence } from './selectedEvidence'
import { namesOf } from './worldPassages'

const labels = { find_in_book: '查前文', read_excerpt: '读原段', lookup_world: '查设定' }
const thin = (text) =>
  Array.from(text || '')
    .slice(0, 200)
    .join('')

// Handles are local to this question. A model never chooses a book, a path,
// a revision or an offset. Even read_excerpt must use a handle we issued.
export async function bookLookup({ chapter, world, sent, changed, event }, signal, step) {
  const passages = []
  const records = []
  const evidence = []
  let record
  function remember(match, excerpt) {
    let id = passages.findIndex(
      (s) =>
        s.match.chapterId === match.chapterId &&
        s.match.start === match.start &&
        s.match.revision === match.revision,
    )
    if (id < 0) {
      id = passages.length
      passages.push({ match, excerpt })
    }
    if (!record.refs.includes(id)) record.refs.push(id)
    return id + 1
  }
  function active() {
    signal.throwIfAborted()
    if (changed()) throw Error('查书范围已变动，请重新发问。')
  }
  async function search(query) {
    const matches = []
    const terms = [
      ...new Set(
        query
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ]
    if (!terms.length || terms.length > 4) throw Error('一次可查一到四个原词。')
    for (const term of terms) {
      active()
      const limit = terms.length === 1 ? 5 : 3
      const hits = await findInBook(chapter, term, limit, true, { signal, sent })
      matches.push({
        term,
        more: hits.length > limit,
        found: hits.slice(0, limit).map((hit) => ({
          id: remember(hit, hit.excerpt),
          chapter: hit.title,
          excerpt: hit.excerpt,
        })),
      })
    }
    return { matches }
  }
  async function lookup(query) {
    const entries = world.entries
      .filter((e) => namesOf(e).some((n) => n.toLowerCase().includes(query.toLowerCase())))
      .slice(0, 4)
    const { sources } = await selectedEvidence(world, entries)
    const cards = entries.map((e) => ({
      name: e.name,
      type: e.type,
      aliases: e.aliases,
      description: thin(e.content),
    }))
    record.cards = cards.map((c) => c.name)
    return {
      cards,
      sources: sources.slice(0, 6).map((s) => {
        evidence.push(s)
        const { passage: p } = s
        return { id: remember(p, thin(p.quote)), chapter: p.title, ...s.payload }
      }),
    }
  }
  async function callTool(name, { query }) {
    active()
    if (typeof query !== 'string' || !query.trim() || query.length > 100)
      throw Error('请给出简短的检索词或引文编号。')
    query = query.trim()
    record.query = query
    try {
      if (name === 'find_in_book') return await search(query)
      if (name === 'lookup_world') return await lookup(query)
      const source = passages[Number(query) - 1]
      if (!source) throw Error('没有这条引文，请先检索关键词。')
      const { passage } = await readExcerpt(chapter.bookId, source.match)
      remember(source.match, source.excerpt)
      return { chapter: passage.title, quote: passage.quote }
    } catch (e) {
      record.error = e.message
      throw e
    }
  }
  let cached,
    inputs = true,
    outputs = true,
    reports = 0,
    receipt
  const loop = createToolLoop({
    maxSteps: 4,
    callTool,
    async turn({ messages, tools }) {
      active()
      // Validate again before releasing excerpts to the selected endpoint.
      if (messages.length > 1) {
        await checkSelection(world, [...evidence, ...passages.map((s) => ({ passage: s.match }))])
        active()
      }
      receipt = await step(messages.slice(1), tools)
      active()
      const { usage } = receipt
      if (usage?.cached != null) cached = (cached || 0) + usage.cached
      if (usage?.inputTokens == null) inputs = false
      if (usage?.outputTokens == null) outputs = false
      if (usage?.totalTokens != null) reports++
      if (receipt.calls?.length > 6 || records.length + (receipt.calls?.length || 0) > 10)
        throw Error('查询次数过多，请缩小范围再问。')
      return receipt
    },
    onEvent(e) {
      if (e.stage === 'tool-start') {
        record = { id: e.callId, name: labels[e.name], refs: [] }
        records.push(record)
        event('正在' + record.name + '…')
      }
      if (e.stage === 'tool-end') {
        Object.assign(record, { ok: e.ok, ms: e.ms })
        event('正在核对原文…')
      }
    },
  })
  const result = await loop.run({ tools: bookTools, abort: () => signal.aborted })
  active()
  if (result.kind !== 'final' || !result.text.trim()) throw Error('没有得到完整答复，请缩小查找范围。')
  const usage = result.usage
  return {
    ...receipt,
    text: result.text,
    tokens: usage?.total,
    usage: usage && {
      inputTokens: inputs ? usage.input : undefined,
      outputTokens: outputs ? usage.output : undefined,
      totalTokens: usage.total,
      cached,
      rounds: usage.rounds,
      partial: reports < usage.rounds,
    },
    lookup: { records, passages },
  }
}
