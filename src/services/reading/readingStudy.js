import { studyPrompt, grounded, queryTerms } from './studyEvidence'
import { atOffset } from './textIndex'
import { readThrough, joinRanges } from './deviceBooks'
import { sections } from './bookWorld'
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
  JSON.stringify([item.id, item.model, item.personal.api, item.personal.baseUrl, item.personal.authorization])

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
  { question = '', earlier, automatic, redo, signal } = {}
) {
  if (!item?.personal) throw Error('请先选择个人 API。')
  const index = atOffset(text.chapters, end - 1)
  const start = text.chapters[Math.max(-1, index - (earlier ? 2 : 0))]?.offset || 0
  const seen = readThrough(book.ranges, end)
  const ranges = seen.filter(([, b]) => b > start).map(([a, b]) => [Math.max(a, start), b])
  if (!ranges.length) throw Error('这里还没有已读片段。')
  if (automatic && (ranges.length !== 1 || ranges[0][0] !== start || ranges[0][1] !== end)) return
  const parts = sections(text, seen)
  const pending = question || redo ? ranges : remaining(ranges, state.done)
  if (!pending.length) return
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
      let raw = (await text.slice(from, Math.min(b, part.end, from + left))).replace(/[\uD800-\uDBFF]$/u, '')
      if (/^[\uDC00-\uDFFF]/u.test(raw)) {
        from++
        raw = raw.slice(1)
      }
      if (!raw.trim()) continue
      sources.push({ from, to: from + raw.length, raw, title: part.title })
      left -= raw.length
    }
  }
  if (!sources.length) return
  sources.sort((a, b) => a.from - b.from)
  const { messages, tools } = studyPrompt(sources, question, item.tools)
  const bytes = new TextEncoder().encode(JSON.stringify({ messages, tools })).length
  const input = Math.ceil(bytes / 2) + 128
  const output = Math.min(1200, item.maxOutputTokens || 1200)
  if (item.contextWindow && item.contextWindow < input + output)
    throw Error('预计超过模型上下文，请缩小阅读范围或更换模型。')
  return {
    messages,
    sources,
    tools,
    question,
    redo,
    automatic,
    end,
    input,
    output,
    model: item.model,
    bytes,
    target: destination(item),
    length: 5000 - left,
    more: total > 5000 - left,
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
      maxOutput: plan.output,
      tools: plan.tools,
    })
    return { ...grounded(result, plan), usage: result.usage }
  }
}

const day = () => new Date().toDateString()
export function reserve(state, book, plan, id) {
  if (state.pending) throw Error('本书已有请求，请先核对用量。')
  const spans = plan.sources.map((s) => [s.from, s.to])
  if (remaining(spans, book.ranges || []).length) throw Error('已读范围已变化，请重新选择。')
  if (!plan.question && !plan.redo && spans.some(([a, b]) => state.done.some(([c, d]) => c < b && a < d)))
    throw Error('部分原文已经整理，请刷新后查看。')
  if (plan.automatic) {
    const auth = state.auto
    if (!auth || auth.id !== plan.automatic || auth.target !== plan.target) throw Error('随读更新已关闭。')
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
    length: plan.length,
    end: plan.end,
  }
}

export function settle(state, id, plan, result) {
  if (state.pending?.id !== id) return
  const n = result?.usage?.totalTokens
  const total = Number.isSafeInteger(n) && n >= 0 ? n : null
  state.receipts = state.receipts.filter((r) => r.day === day())
  state.receipts.push({ ...state.pending, total, usage: result?.usage })
  delete state.pending
  if (total == null || (plan.automatic && !result?.items.length)) delete state.auto
  if (!plan.question && result?.items.length) {
    state.done = joinRanges([...state.done, ...plan.sources.map((s) => [s.from, s.to])])
    const held = state.notes.filter(
      (n) => !result.items.some((m) => m.offset === n.offset && m.word === n.word && n.revealed === plan.end)
    )
    state.notes = [...held, ...result.items.map((row) => ({ ...row, revealed: plan.end }))].sort(
      (a, b) => a.offset - b.offset
    )
  }
}
