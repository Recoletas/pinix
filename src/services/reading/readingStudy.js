import { worldMode, groundedDelta, withRoster, deltaVersion } from './worldDelta'
import { worldProgress, knownPeople, commitChanges, checkedSources } from './worldRecords'
import { studyPrompt, grounded, queryTerms } from './studyEvidence'
import { atOffset } from './textIndex'
import { readThrough, joinRanges } from './deviceBooks'
import { questionSources } from './questionSources'
import { sections } from './bookWorld'
import { cutPoint } from './studySlices'
import { modelConfig, readKey } from '../../platform/network/personalProvider'

// Only material visible at the time of confirmation may become a source.
function remaining(ranges, done) {
  let i = 0
  const result = []
  for (let [a, b] of ranges) {
    while (i < done.length && done[i][1] <= a) i++
    for (let j = i; j < done.length && done[j][0] < b; j++) {
      if (done[j][0] > a) result.push([a, done[j][0]])
      a = Math.max(a, done[j][1])
    }
    if (a < b) result.push([a, b])
  }
  return result
}

export const destination = (item) =>
  item?.personal &&
  JSON.stringify([
    item.id,
    item.model,
    item.personal.api,
    item.personal.baseUrl,
    item.personal.authorization,
    worldMode(item),
    item.maxOutputTokens,
  ])

export function crossedChapter(text, previous, span) {
  if (!previous || span[0] > previous[1] || span[0] < previous[0] || span[1] <= previous[1]) return
  const list = text.chapters
  const i = atOffset(list, previous[1] - 1)
  const next = list[i + 1]?.offset
  if (i >= 0 && next < span[1] && span[0] <= next) return [list[i].offset, next]
}

// In a long chapter, a prefix often misses both sides of a reader's question.
// Search the approved intervals locally, never across a gap in the reading.
async function questionRanges(text, ranges, question, budget, signal) {
  const terms = [...queryTerms(question)].slice(0, 6)
  const matches = new Map()
  const windows = []
  for (let i = ranges.length - 1; i >= 0 && matches.size < terms.length; i--) {
    const [start, end] = ranges[i]
    for (let b = end; b > start && matches.size < terms.length; b -= 65536) {
      signal?.throwIfAborted()
      const a = Math.max(start, b - 65536)
      const page = await text.slice(a, Math.min(b + 32, end))
      for (const word of terms) {
        if (matches.has(word)) continue
        const at = page.lastIndexOf(word)
        if (at >= 0) matches.set(word, [start, end, a + at])
      }
    }
  }
  const width = Math.floor(budget / (matches.size || 1))
  if (matches.size) {
    for (const [a, b, pos] of matches.values()) {
      const from = Math.max(a, Math.min(pos - Math.floor(width / 2), b - width))
      windows.push([from, Math.min(b, from + width)])
    }
  } else {
    for (const [a, b] of ranges.slice().reverse()) {
      windows.push([Math.max(a, b - budget), b])
      budget -= b - a
      if (budget <= 0) break
    }
  }
  return joinRanges(windows)
}

export async function studyPlan(
  book,
  text,
  state,
  item,
  end,
  { question = '', earlier, readIndex, automatic, redo, signal, excluded = [], roster = true } = {},
) {
  if (!item?.personal) throw Error('请先选择个人 API。')
  const index = atOffset(text.chapters, end - 1)
  const start = text.chapters[Math.max(-1, index - (earlier ? 2 : 0))]?.offset || 0
  const seen = readThrough(book.ranges, end)
  const search = !!(question && readIndex && !automatic)
  const ranges = search ? seen : seen.filter(([, b]) => b > start).map(([a, b]) => [Math.max(a, start), b])
  if (!ranges.length) throw Error('这里还没有已读片段。回到正文，停留两秒后再试。')
  if (automatic && (ranges.length !== 1 || ranges[0][0] !== start || ranges[0][1] !== end)) return
  const parts = sections(text, seen)
  const mode = question ? 'ask' : worldMode(item)
  const delta = mode === 'schema' || mode === 'tools'
  // A page turn must not spend another request on a failed manual selection.
  if (automatic && state.receipts.some((r) => r.failed && r.end > start && r.end <= end && r.mode === mode)) return
  const history = automatic
    ? joinRanges([...state.done, ...worldProgress(state)])
    : delta
      ? worldProgress(state)
      : state.done
  const pending = question || redo ? ranges : remaining(ranges, history)
  if (!pending.length) return
  // A reader may have processed everything up to their then-current page.
  // Only a new, contiguous tail after that page can be sent on a page turn.
  // Never fill an omitted section or continue a previous automatic batch.
  if (automatic && (pending.length !== 1 || pending[0][1] !== end)) return
  if (automatic && pending[0][0] > start) {
    const last = state.receipts.findLast((r) => r.mode !== 'ask' && r.end > start && r.end <= end)
    if (!last || last.auto || last.failed || last.remaining !== 0 || last.end !== pending[0][0]) return
  }
  const base = {
    mode, delta, revision: scopeRevision(state, book), seen, question, redo, automatic, end, earlier,
    model: item.model, target: destination(item), search,
  }
  if (search) {
    const sources = await questionSources(text, seen, parts, end, question, readIndex, signal)
    return studyPacket({ ...base, available: sources.reduce((n, s) => n + s.raw.length, 0) }, item, sources)
  }
  const sources = []
  let left = 5000
  const total = pending.reduce((n, [a, b]) => n + b - a, 0)
  const selected =
    question && total > left ? await questionRanges(text, pending, question, left, signal) : pending
  // Prefer the current chapter over earlier chapters. Keep the ranges disjoint
  // so a quote can never bridge a skipped paragraph or a chapter boundary.
  for (let i = index; i >= index - (earlier ? 2 : 0) && i >= -1; i--) {
    const part = parts.get(i)
    if (!part) continue
    for (const [a, b] of selected) {
      if (a >= part.end || b <= part.start || !left || sources.length === 24) continue
      let from = Math.max(a, part.start)
      const to = Math.min(b, part.end)
      let raw = await text.slice(from, Math.min(to, from + left))
      const truncated = !question && from + raw.length < to
      if (truncated && left >= 256) {
        // Leave room for a complete sentence at the boundary. Never read
        // ahead, even by one character, outside the allowed interval.
        const stop = cutPoint(raw, left - 1, Math.floor(left * 0.85))
        raw = raw.slice(0, stop)
      }
      raw = raw.replace(/[\uD800-\uDBFF]$/u, '')
      if (/^[\uDC00-\uDFFF]/u.test(raw)) {
        from++
        raw = raw.slice(1)
      }
      if (!raw.trim()) continue
      sources.push({ from, to: from + raw.length, raw, title: part.title })
      left = truncated ? 0 : left - raw.length
    }
  }
  if (!sources.length) return
  sources.sort((a, b) => a.from - b.from)
  const includeRoster = delta && roster && (!automatic || !!state.auto?.roster)
  const people = includeRoster ? await knownPeople(text, book, state, sources[0].from, signal, end) : []
  base.available = total
  return studyPacket(base, item, sources, people, excluded)
}

// Rebuild the exact outbound payload from the preview. Editing the selection
// cannot fetch any new text, repair a gap or silently add another person.
export function studyPacket(base, item, sources, people = [], excluded = []) {
  const { delta, question, mode } = base
  const length = sources.reduce((n, s) => n + s.raw.length, 0)
  const prompt = delta
    ? withRoster(sources, mode, people, excluded)
    : studyPrompt(sources, question, !!question && item.tools)
  const { messages, tools, schema } = prompt
  const bytes = new TextEncoder().encode(JSON.stringify({ messages, tools, schema })).length
  const input = Math.ceil(bytes / 2) + 128
  const output = item.maxOutputTokens || (mode === 'quotes' ? 1200 : 4096)
  const tooBig = !!item.contextWindow && item.contextWindow < input + output
  if (base.automatic && tooBig) throw Error('预计超过模型上下文。')
  return {
    ...base, ...prompt, sources, input, output, bytes, length, excluded, tooBig,
    more: length < base.available,
  }
}

const scopeRevision = (state, book) => JSON.stringify([state.world?.revision || 0, book.clues || []])

export function checkPlan(state, book, plan) {
  if (!plan.sources.length || plan.sources.length > 24 || plan.length > 5000 || plan.tooBig)
    throw Error('请重新选择要发送的原文。')
  if ((plan.search || !plan.question) && plan.revision !== scopeRevision(state, book))
    throw Error('线索或名册有变化，请重新预览。')
  const spans = [
    ...plan.sources.map((s) => [s.from, s.to]),
    ...(plan.cards || []).flatMap((card) => card.sources.map((s) => [s.offset, s.end])),
  ]
  if (remaining(joinRanges(spans), readThrough(book.ranges, plan.end)).length)
    throw Error('已读范围已变化，请重新选择。')
  if (plan.automatic) {
    const auth = state.auto
    if (
      !auth ||
      auth.id !== plan.automatic ||
      auth.target !== plan.target ||
      auth.version !== deltaVersion ||
      (!auth.roster && plan.cards?.length)
    )
      throw Error('随读更新已关闭。')
  }
}

export async function checkOriginals(text, plan, signal) {
  const proof = (plan.cards || []).flatMap((c) => c.sources)
  const good = await checkedSources(text, proof, plan.seen, signal)
  if (proof.some((s) => !good.has(s))) throw Error('名册依据已变更，请重新预览。')
  for (const source of plan.sources) {
    signal.throwIfAborted()
    if ((await text.slice(source.from, source.to)) !== source.raw) throw Error('原文已更改，请重新选择。')
  }
}

export async function studyRequest(owner, item, plan, signal) {
  const { providerTurn } = await import('../writing/providerClient')
  const key = await readKey(owner, item.personal)
  signal.throwIfAborted()
  if (!key) throw Error('本机未保存该接口的密钥，请在模型设置中填写。')
  const config = modelConfig(item.personal, item, key)
  return async () => {
    const result = await providerTurn(config, plan.messages, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      task: plan.delta ? 'world' : 'reading',
      maxOutput: plan.output,
      tools: plan.tools,
      schema: plan.schema,
    })
    try {
      const data = plan.delta ? groundedDelta(result, plan) : grounded(result, plan)
      return { ...data, usage: result.usage, reported: result.model }
    } catch (error) {
      error.usage = result.usage
      throw error
    }
  }
}

const day = () => new Date().toDateString()
export function reserve(state, book, plan, id) {
  if (state.pending) throw Error('本书已有请求，请先核对用量。')
  const spans = plan.sources.map((s) => [s.from, s.to])
  checkPlan(state, book, plan)
  const done = plan.automatic ? [...state.done, ...worldProgress(state)] : plan.delta ? worldProgress(state) : state.done
  if (!plan.question && !plan.redo && spans.some(([a, b]) => done.some(([c, d]) => c < b && a < d)))
    throw Error('部分原文已经整理，请刷新后查看。')
  if (plan.automatic) {
    const auth = state.auto
    const used = state.receipts.filter((r) => r.auto && r.day === day())
    if (
      used.length >= auth.chapters ||
      used.some((r) => r.total == null) ||
      used.reduce((n, r) => n + r.total, 0) + plan.bytes + 256 + plan.output > auth.tokens
    )
      throw Error('已到今日随读上限，或本章预计超出剩余额度。')
  }
  state.pending = {
    id,
    day: day(),
    auto: !!plan.automatic,
    model: plan.model,
    mode: plan.mode,
    roster: plan.cards?.length || 0,
    length: plan.length,
    ...(!plan.question && { remaining: plan.available - plan.length, earlier: !!plan.earlier }),
    end: plan.end,
  }
}

export function settle(state, id, plan, result) {
  if (state.pending?.id !== id) return
  const n = result?.usage?.totalTokens
  const total = Number.isSafeInteger(n) && n >= 0 ? n : null
  state.receipts = state.receipts.filter((r) => r.day === day())
  state.receipts.push({
    ...state.pending,
    total,
    usage: result?.usage,
    reported: result?.reported,
    failed: !result?.items || !!result.rejected,
    ...(result?.changes && { changes: result.changes.length }),
  })
  delete state.pending
  if (
    total == null ||
    (plan.automatic && (!result?.items || result.rejected || (!plan.delta && !result.items.length)))
  )
    delete state.auto
  if (plan.delta && result?.changes) {
    const ranges = plan.sources.map((s) => [s.from, s.to])
    const coverage = remaining(ranges, joinRanges(result.deferred))
    commitChanges(state, { changes: result.changes, coverage }, id)
  }
  if (!plan.question && result?.items?.length) {
    if (!plan.delta) state.done = joinRanges([...state.done, ...plan.sources.map((s) => [s.from, s.to])])
    // Keep standalone quotations; claims have their own evidence and edit history.
    const items = plan.delta
      ? result.items.filter(
          (s) =>
            !result.changes.some((c) =>
              c.sources.some((hit) => hit.offset === s.offset && hit.end === s.end),
            ),
        )
      : result.items
    const held = state.notes.filter(
      (n) => !items.some((m) => m.offset === n.offset && m.word === n.word && n.revealed === plan.end),
    )
    state.notes = [...held, ...items.map((row) => ({ ...row, revealed: plan.end }))].sort(
      (a, b) => a.offset - b.offset,
    )
  }
}
