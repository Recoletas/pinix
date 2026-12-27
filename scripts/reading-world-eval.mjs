/* eslint-disable no-console */
// Offline replay of the 2026-12-27 Flash tool arguments for two public serials.
// No provider, device library, raw conversation or API configuration is loaded.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { serials } from '../community/serials.mjs'
import { groundedDelta, probeLine, verifyProbe, withRoster } from '../src/services/reading/worldDelta.js'

const samples = JSON.parse(await readFile(new URL('./fixtures/reading-world.json', import.meta.url), 'utf8'))
const chapter = (title) => {
  const first = serials.find((s) => s.chapters[0].title === title).chapters[0]
  return '第一章 ' + first.title + '\n' + first.body
}
const texts = { probe: probeLine, S1: chapter('代取'), S6: chapter('请仙长脱鞋') }

// Fixed goals from section 5. Several mentions of the same goal count once.
const goals = {
  S1: {
    门卫: (c) => c.kind === 'identity' && c.subject === '沈砚' && c.object === '门卫',
    放箱: (c) => c.subject === '沈砚' && c.action === '搁到' && c.item === '纸箱' && c.place === '窗台',
    广播: (c) => c.status === '传闻' && c.subject === '北桥南引桥' && c.item === '垮塌',
  },
  S6: {
    祖师: (c) => c.kind === 'identity' && c.subject === '赵青芜' && c.object.endsWith('祖师'),
    同一人: (c) =>
      c.kind === 'alias' &&
      [c.subject, c.object].includes('赵青芜') &&
      [c.subject, c.object].includes('师父'),
    师承: (c) => c.subject === '白小满' && c.action === '师从' && c.object === '赵青芜',
    超重: (c) =>
      c.subject === '师父' && c.amount === '三两七钱' && c.sources.some((s) => s.quote.includes('超了')),
    过关: (c) => c.kind === 'rule' && c.subject === '两讫' && c.object.endsWith('过关'),
  },
}

const groups = new Map()
for (const { id, model, inputHash, usage, reply } of samples) {
  const group = id === 'probe' ? id : id.slice(0, 2)
  const text = texts[group]
  const from = id === 'S6b' ? 256 : 0
  const end = id === 'S6a' ? 256 : text.length
  const sources = [{ from, to: end, raw: text.slice(from, end) }]
  const { messages, tools, passages } = withRoster(sources, 'tools', [])
  const digest = createHash('sha256').update(JSON.stringify({ messages, tools })).digest('hex')
  assert.equal(digest.slice(0, 12), inputHash, id + ' prompt or sample has changed')
  const tool = { finishReason: 'tool_use', calls: [{ name: 'world_delta', arguments: reply }] }
  const plan = { sources, passages, end }
  const result = groundedDelta(tool, { ...plan, mode: 'tools' })
  // The schema path is a simulation with the same arguments, not another paid run.
  const json = { finishReason: 'stop', text: JSON.stringify(reply), calls: [] }
  assert.deepEqual(groundedDelta(json, { ...plan, mode: 'schema' }), result)
  for (const hit of result.items) assert.equal(hit.quote, text.slice(hit.offset, hit.end))
  if (group === 'probe') {
    verifyProbe(tool, 'tools')
    continue
  }
  const key = [id === group ? 'full' : 'split', group, model].join(' ')
  if (!groups.has(key)) groups.set(key, { hits: new Set(), count: 0, rejected: 0, tokens: 0, group })
  const bucket = groups.get(key)
  bucket.tokens += usage.totalTokens
  bucket.rejected += result.rejected
  bucket.count += result.changes.length
  for (const c of result.changes) {
    for (const [target, check] of Object.entries(goals[group])) {
      if (check(c) && (target === '广播' || c.status === '明示')) bucket.hits.add(target)
    }
    if (process.argv.includes('--review')) {
      console.log(model, id, c.status, c.kind, c.subject, c.action, c.object, c.item, c.place, c.amount || '')
      for (const s of c.sources) console.log(' ', s.offset, s.quote)
    }
  }
}
for (const [key, { hits, count, rejected, tokens, group }] of groups) {
  const missed = Object.keys(goals[group]).filter((k) => !hits.has(k))
  console.log(key, hits.size + '/' + Object.keys(goals[group]).length, { missed, count, rejected, tokens })
}

// Keep synthetic contrasts separate from model scores. All role words are
// literal in both examples, so substring checks alone would accept both.
const contrasts = [
  ['称呼', ['周宁', '小满'], '大家都管周宁叫小满。', '周宁叫小满开门。'],
  ['交接', ['清河', '递给', '周宁', '信'], '清河把信递给周宁。', '清河看见阿光把信递给周宁。'],
  ['事件', ['林曼', '穿过', '城门'], '林曼穿过城门。', '林曼抵达广场。方哲穿过了城门。'],
  ['方位', ['南仓', '东边', '北桥'], '南仓在北桥东边。', '北桥东边没有南仓。'],
  ['关系', ['温宁', '师从', '郭城'], '我叫温宁，我师父是郭城。', '甲说：“我叫温宁。”乙说：“我师父是郭城。”'],
]
for (const [kind, words, yes, no] of contrasts) {
  for (const raw of [yes, no]) {
    const sources = [{ raw, from: 0, to: raw.length }]
    const rows = [{ kind, words, refs: [1], status: '明示' }]
    const response = { finishReason: 'stop', text: JSON.stringify({ rows }), calls: [] }
    const result = groundedDelta(response, { mode: 'schema', sources, end: raw.length })
    assert.equal(result.changes.length, Number(raw === yes), raw)
  }
}
console.log('synthetic contrast pairs', contrasts.length)
