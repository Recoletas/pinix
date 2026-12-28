/* eslint-disable no-console */
// Offline replay of the Flash tool arguments. Preserve each experiment's exact prompt.
// No provider, device library, raw conversation or API configuration is loaded.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { serials } from '../community/serials.mjs'
import { groundedDelta, probeLine, verifyProbe, withRoster } from '../src/services/reading/worldDelta.js'
import { readingSlices } from '../src/services/reading/studySlices.js'
import { localLines } from '../src/services/reading/readingAtlas.js'

const samples = JSON.parse(await readFile(new URL('./fixtures/reading-world.json', import.meta.url), 'utf8'))
const story = (await readFile(new URL('./fixtures/reading-pier.txt', import.meta.url), 'utf8')).replaceAll('\r\n', '\n')
const pier = JSON.parse(await readFile(new URL('./fixtures/reading-pier.json', import.meta.url), 'utf8'))
const oldPrompt = (await readFile(new URL('./fixtures/reading-world-prompt.txt', import.meta.url), 'utf8')).replaceAll('\r\n', '\n')
const play = (await readFile(new URL('./fixtures/reading-double.txt', import.meta.url), 'utf8')).replaceAll('\r\n', '\n')
const trials = JSON.parse(await readFile(new URL('./fixtures/reading-double.json', import.meta.url), 'utf8'))
// A journey must survive a page break. The same words in reported speech,
// a future plan or a sentence with two travellers cannot become a route.
const trip = '方晴从春和剧院出发，经过柳桥，走进清江书店。'
const lines = [
  [trip, ['方晴', '春和剧院', '柳桥', '清江书店']],
  ['陈茵已经从东站搭车到了市立医院，才发现手机没电了。', ['陈茵', '东站', '市立医院']],
  ['“我听过。' + trip + '真的。”'],
  ['方晴打算从柳桥走到春和剧院。'],
  ['周遥拟从北桥走到东桥。'],
  ['孙海称从西镇赶到了东镇。'],
  ['马车从北门走到南门。'],
  ['方晴从柳桥出发，许梨走到春和剧院。'],
]
for (const [body, expected] of lines) {
  for (let i = 1; i < body.length; i++) {
    const first = localLines({ from: 0, body: body.slice(0, i) }, '', body)
    const second = localLines({ from: i, body: body.slice(i) }, body.slice(0, i), body, first.depth)
    const routes = [...first.hits, ...second.hits].filter((l) => l.kind === 'route')
    assert.deepEqual(routes.map((r) => [r.person, ...r.stops]), expected ? [expected] : [], body)
  }
}
for (const row of trials) {
  const stage = play.indexOf('第二章')
  assert.deepEqual([row.from, row.to], row.id === 'tickets' ? [0, stage] : [stage, play.length])
  samples.push(row)
}
const boundary = story.indexOf('第二章　退件')
const pieces = readingSlices([{ raw: story.slice(0, boundary), from: 0, to: boundary }])
const scope = { whole: [0, boundary], across: [boundary, story.length] }
for (const [i, id] of ['start', 'finish'].entries()) scope[id] = [pieces[i].from, pieces[i].to]
const cards = [
  { name: '周百川', aliases: ['老周'], identity: '', sources: [] },
  { name: '江棠', aliases: [], identity: '港务员', sources: [] },
]
for (const row of pier) {
  assert.deepEqual([row.from, row.to], scope[row.id])
  samples.push({ ...row, group: row.id === 'across' ? '退件' : '失物', split: ['start', 'finish'].includes(row.id) })
}
const chapter = (title) => {
  const first = serials.find((s) => s.chapters[0].title === title).chapters[0]
  return '第一章 ' + first.title + '\n' + first.body
}
const texts = { probe: probeLine, S1: chapter('代取'), S6: chapter('请仙长脱鞋'), 失物: story, 退件: story, tickets: play, stage: play }

// Fixed goals from section 5. Several mentions of the same goal count once.
const goals = {
  tickets: {
    师承: (c) => c.kind === 'relation' && c.subject === '许梨' && c.action === '师从' && c.object === '贺春山',
    售票: (c) => c.kind === 'identity' && c.subject === '方晴' && c.object === '售票员',
    工牌: (c) => c.kind === 'event' && c.subject === '方晴' && c.action === '递给' && c.object === '贺春山' && c.item === '两张工牌',
  },
  stage: {
    剧院: (c) => c.kind === 'place' && c.subject === '春和剧院' && c.action === '东侧' && c.object === '柳桥',
    街道: (c) => c.kind === 'place' && c.subject === '新安街' && c.action === '以北' && c.object === '柳桥',
    传闻: (c) => c.kind === 'relation' && c.subject === '许梨' && c.action === '师从' && c.object === '贺春山' && c.status === '传闻',
  },
  失物: {
    港务员: (c) => c.kind === 'identity' && c.subject === '江棠' && c.object === '港务员',
    别名: (c) => c.kind === 'alias' && c.subject === '周百川' && c.object === '老周',
    白塔: (c) => c.kind === 'place' && c.subject === '白塔' && c.action === '北面' && c.object === '鱼市',
    钟楼: (c) => c.kind === 'place' && c.subject === '钟楼' && c.action === '东侧' && c.object === '白塔',
    签字: (c) => c.kind === 'rule' && c.subject === '认领遗物' && c.object.endsWith('失主本人签字'),
    交接: (c) => c.subject === '老周' && c.action === '交给' && c.object === '江棠' && c.item === '铜钥匙',
  },
  退件: {
    原主: (c) => c.subject === '江棠' && c.action === '还给' && c.object === '老周' && c.item === '铜钥匙' &&
      c.via.some((link) => link.as === '周百川'),
    海关: (c) => c.kind === 'place' && c.subject === '海关' && c.action === '西面' && c.object === '鱼市',
  },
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
for (const sample of samples) {
  const { id, model, inputHash, usage, reply } = sample
  const group = sample.group ?? (id in texts ? id : id.slice(0, 2))
  const text = texts[group]
  const from = sample.from ?? (id === 'S6b' ? 256 : 0)
  const end = sample.to ?? (id === 'S6a' ? 256 : text.length)
  const sources = [{ from, to: end, raw: text.slice(from, end) }]
  const previous = sample.series !== 'revised'
  const roster = id === 'stage' && previous ? [{ name: '方晴', identity: '售票员', aliases: [], sources: [] }] : []
  const prompt = withRoster(sources, 'tools', id === 'across' ? cards : roster)
  const { messages, tools, passages } = prompt
  if (previous) messages[0].content = oldPrompt + (prompt.known.length ? 'known 仅供区分人物，不能代替引文。' : '')
  const digest = createHash('sha256').update(JSON.stringify({ messages, tools })).digest('hex')
  assert.equal(digest.slice(0, 12), inputHash, id + ' prompt or sample has changed')
  const tool = { finishReason: 'tool_use', calls: [{ name: 'world_delta', arguments: reply }] }
  const plan = { sources, passages, end, cards: prompt.cards }
  const result = groundedDelta(tool, { ...plan, mode: 'tools' })
  // The schema path is a simulation with the same arguments, not another paid run.
  const json = { finishReason: 'stop', text: JSON.stringify(reply), calls: [] }
  assert.deepEqual(groundedDelta(json, { ...plan, mode: 'schema' }), result)
  for (const hit of result.items) assert.equal(hit.quote, text.slice(hit.offset, hit.end))
  if (group === 'stage') {
    assert.ok(result.changes.every((c) => !c.via.length && (c.action !== '师从' || c.status === '传闻')))
  }
  if (group === 'probe') {
    verifyProbe(tool, 'tools')
    continue
  }
  const split = sample.split ?? id !== group
  const key = [sample.series ?? (split ? 'split' : 'full'), group, model].join(' ')
  if (!groups.has(key)) groups.set(key, { hits: new Set(), count: 0, rejected: 0, tokens: 0, group })
  const bucket = groups.get(key)
  bucket.tokens += usage.totalTokens
  bucket.rejected += result.rejected
  bucket.count += result.changes.length
  for (const c of result.changes) {
    for (const [target, check] of Object.entries(goals[group])) {
      if (check(c) && (target === '广播' || target === '传闻' || c.status === '明示')) bucket.hits.add(target)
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
  ['称呼', ['周宁', '小满'], '周宁，本名小满。', '周宁的女儿小名叫小满。'],
  ['身份', ['周宁', '掌柜'], '掌柜周宁推门而入。', '那个冒充掌柜周宁的人跑了。'],
  ['交接', ['清河', '递给', '周宁', '信'], '清河把信递给周宁。', '清河看见阿光把信递给周宁。'],
  ['事件', ['林曼', '穿过', '城门'], '林曼穿过城门。', '林曼抵达广场。方哲穿过了城门。'],
  ['方位', ['南仓', '东边', '北桥'], '南仓在北桥东边。', '北桥东边没有南仓。'],
  ['方位', ['南仓', '东边', '北桥'], '北桥东边就是南仓。', '北桥东边有旅馆，南仓在西边。'],
  ['方位', ['南仓', '东边', '北桥'], '北桥东边有南仓。', '北桥东边有南仓储备的货物。'],
  ['方位', ['南仓', '东边', '北桥'], '南仓就在北桥东边。', '南仓就在北桥东边吗？'],
  ['规则', ['送件', '留名'], '凡是送件，须留名。', '送件的男人觉得留名太蠢了。'],
  ['关系', ['温宁', '师从', '郭城'], '我叫温宁，我师父是郭城。', '甲说：“我叫温宁。”乙说：“我师父是郭城。”'],
  ['关系', ['温宁', '师从', '郭城'], '我叫温宁，我的师父就是郭城。', '温宁看着小满拜郭城为师。'],
  ['关系', ['温宁', '师从', '郭城'], '郭城收了温宁为徒。', '街坊都说郭城收了温宁为徒。'],
  ['方位', ['兰桥', '以北', '南街'], '南街以北是兰桥。', '据说南街以北是兰桥。'],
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
