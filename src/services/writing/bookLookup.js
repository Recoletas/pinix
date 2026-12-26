import { createToolLoop } from '@pinax/core/agent/carrierToolLoop'
import { bookTools, bookToolsFor, bookStepLimit } from '../../../community/bookTools.mjs'
import { scanBook, readExcerpt } from './discussion'
import { checkSelection, selectedEvidence } from './selectedEvidence'
import { namesOf } from './worldPassages'

const labels = { find_in_book: '查前文', read_excerpt: '读原段', lookup_world: '查设定' }
function termsOf(query) {
  if (typeof query !== 'string' || query.length > 100) return []
  const words = [
    ...new Set(
      query
        .split(/[|｜]/u)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
  return words.length <= 4 ? words : []
}
const thin = (text) =>
  Array.from(text || '')
    .slice(0, 200)
    .join('')

// Handles are local to this question. A model never chooses a book, a path,
// a revision or an offset. Even read_excerpt must use a handle we issued.
export async function bookLookup({ chapter, world, sent, changed, event }, signal, step) {
  const passages = []
  const records = []
  const sentText = new Set()
  const fullText = new Set()
  const searches = new Map()
  const order = new Map(
    world.ctx.order.map((c, i) => [c.chapterId, { ...c, index: i + 1 }]).filter(([, c]) => c.same),
  )
  function heading(hit) {
    const { title } = hit
    const position = order.get(hit.chapterId)
    if (!position || /^第.+[章节回]/u.test(title)) return title
    return '第' + position.index + '章' + (title ? '〈' + title + '〉' : '')
  }
  let record, batch
  function remember(match, excerpt) {
    let id = passages.findIndex(
      (s) =>
        s.match.chapterId === match.chapterId &&
        s.match.revision === match.revision &&
        (s.match.start === match.start || (s.match.from <= match.start && match.end <= s.match.to)),
    )
    if (id < 0) {
      id = passages.length
      passages.push({ match, excerpt, chapter: heading(match) })
    }
    if (!record.refs.includes(id)) record.refs.push(id)
    return 'R' + (id + 1)
  }
  function active() {
    signal.throwIfAborted()
    if (changed()) throw Error('查书范围已变动，请重新发问。')
  }
  async function search(query) {
    const terms = termsOf(query)
    if (!terms.length) throw Error('一次可查一到四个原词。')
    const limit = terms.length === 1 ? 5 : 3
    // Providers often split one question into several parallel calls. The
    // Core loop executes them in order; share one reader transaction.
    const pending = batch.filter((t) => !searches.has(t))
    if (pending.length) {
      const results = await scanBook(chapter, pending, {
        limit: 5,
        throughCurrent: true,
        signal,
        sent,
        group: true,
        allowed: order,
      })
      active()
      for (const { term, hits } of results) searches.set(term, hits)
    }
    const excerpts = []
    // Navigation retains each term's position locally. Providers receive only
    // the shared passage handles and the first copy of each excerpt.
    record.terms = terms.map((term) => {
      const hits = searches.get(term)
      const found = new Map()
      for (const hit of hits.slice(0, limit)) {
        const id = remember(hit, hit.excerpt)
        if (!found.has(id)) found.set(id, hit)
        if (sentText.has(id)) continue
        sentText.add(id)
        if (hit.full) fullText.add(id)
        excerpts.push({ id, chapter: heading(hit), excerpt: hit.excerpt })
      }
      return { term, more: hits.length > limit, hits: [...found].map(([id, match]) => ({ id, match })) }
    })
    const matches = record.terms.map(({ term, more, hits }) => ({ term, more, found: hits.map((h) => h.id) }))
    return { matches, excerpts }
  }
  async function expand(query) {
    const index = /^R?([1-9]\d*)$/i.exec(query)?.[1]
    const source = passages[Number(index) - 1]
    if (!source) throw Error('没有这条引文，请先检索关键词。')
    const id = remember(source.match, source.excerpt)
    if (fullText.has(id)) return { id, complete: true, message: '这个编号已给出整段原文。' }
    const { passage } = await readExcerpt(chapter.bookId, source.match)
    active()
    fullText.add(id)
    sentText.add(id)
    return { id, chapter: source.chapter, quote: passage.quote }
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
        const { passage: p } = s
        return { id: remember(p, thin(p.quote)), chapter: heading(p), ...s.payload }
      }),
    }
  }
  async function callTool(name, { query }) {
    active()
    try {
      if (typeof query !== 'string' || !query.trim() || query.length > 100)
        throw Error('请给出简短的检索词或引文编号。')
      query = query.trim()
      record.query = query
      const result = await tools[name](query)
      active()
      return result
    } catch (e) {
      record.error = e.message
      throw e
    }
  }
  const tools = { find_in_book: search, read_excerpt: expand, lookup_world: lookup }
  let cached,
    inputs = true,
    outputs = true,
    reports = 0,
    receipt
  const loop = createToolLoop({
    maxSteps: bookStepLimit,
    callTool,
    async turn({ messages }) {
      active()
      // Validate again before releasing excerpts to the selected endpoint.
      if (messages.length > 1) {
        await checkSelection(
          world,
          passages.map((s) => ({ passage: s.match })),
        )
        active()
      }
      const history = messages.slice(1)
      receipt = await step(history, bookToolsFor(history))
      active()
      const { usage } = receipt
      if (usage?.cached != null) cached = (cached || 0) + usage.cached
      if (usage?.inputTokens == null) inputs = false
      if (usage?.outputTokens == null) outputs = false
      if (usage?.totalTokens != null) reports++
      if (receipt.calls?.length > 6 || records.length + (receipt.calls?.length || 0) > 10)
        throw Error('查询次数过多，请缩小范围再问。')
      batch = [
        ...new Set(
          (receipt.calls || [])
            .filter((c) => c.name === 'find_in_book')
            .flatMap((c) => termsOf(c.arguments?.query)),
        ),
      ]
      return receipt
    },
    onEvent(e) {
      if (e.stage === 'tool-unknown') {
        records.push({ id: e.callId, name: e.name, refs: [], error: '模型请求了未开放的工具' })
      }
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
  if (!result.text && records.at(-1)?.error) throw Error(records.at(-1).error)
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
