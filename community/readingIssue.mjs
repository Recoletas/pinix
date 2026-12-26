import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { gloves, reply, margin } from './letters.mjs'

const hp = '哈利·波特'
const conan = '名侦探柯南'
const person = (name, fandom, object = '', role = 'lead', at = '') => ({ name, fandom, object, role, at })
const pair = (type, at = '') => [{ type, at, participants: [0, 1], directed: false }]
const harry = person('哈利·波特', hp, 'harry')
const dudley = person('达力', hp, 'dudley')
const dobby = person('多比', hp, 'dobby')
const war = { name: '战后' }
const memory = { name: '童年' }
const mystery = { name: '推理' }
const card = (people, themes = [], relationships = []) => ({ people, themes, relationships })

export const issueIndex = {
  tomorrow: card([
    person('林晚', '', 'lin'), person('沈砚', '', 'shen', 'support', 'rain'),
    person('访客', '', 'guest', 'support', 'door'),
  ], [mystery]),
  ascension: card([
    person('白小满', '', 'seller', 'lead', 'scale'), person('赵青芜', '', 'master', 'lead', 'scale'),
  ], [{ name: '仙侠' }]),
  table: card([
    person('周桃', '', 'daughter', 'lead', 'reviews'), person('爸爸', '', 'dad', 'support', 'reviews'),
  ], [{ name: '美食' }], pair('family', 'reviews')),
  'classic-pass': card([
    person('林冲','','lin'), person('李小二','','li','support','road'),
    person('老军','','keeper','support','road'), person('陆虞候','','lu','support','door'),
  ], [{name:'武侠'}]),
  'classic-feast': card([
    person('刘备','','liu'), person('曹操','','cao'),
    person('关羽','','guan','support','brothers'), person('张飞','','zhang','support','brothers'),
  ], [{name:'权谋'}]),
  'classic-valley': card([person('渔人','','boatman')],[{name:'山水'}]),
  'classic-cricket': card([
    person('成名','','cheng'), person('成子','','boy','support','wall'),
    person('成妻','','wife','support','paper'),
  ], [{name:'志怪'}], pair('family','wall')),
  'hogsmeade-mending': card([dobby], [war]),
  'three-coins': card([dobby], [war]),
  'mending-gloves': card([{ ...dobby, role: 'cameo' }], [war]),
  'owl-post': card([harry, { ...dudley, role: 'support' }], [memory, war], pair('family')),
  'dudley-reply': card([dudley, { ...harry, role: 'support' }], [memory, war], pair('family')),
  'return-address': card([harry, dudley], [memory], pair('family')),
  'green-marble': card([harry], [memory]),
  'beika-owl': card(
    [person('江户川柯南', conan, 'conan'), person('赫敏·格兰杰', hp, 'hermione', 'support', 'text')],
    [mystery],
    pair('partners', 'text'),
  ),
  'conan-birthday': card(
    [person('毛利兰', conan), person('工藤新一', conan)],
    [{ name: '日常' }],
    pair('lovers'),
  ),
  winter: card(
    [person('李维德', '', 'li'), person('温斯顿', '', 'wen', 'support', 'letters')],
    [{ name: '奇幻' }, mystery],
  ),
  watch: card([person('李维德', '', 'li')], [{ name: '奇幻' }]),
  riddle: card([], [mystery]),
}

// Pin the editorial selection to a unique sentence, including when bundled copy changes.
export function sceneAt(story, phrase) {
  const lines = splitParagraphs(story.chapters[0].body)
  const found = lines.map((text, i) => (text.includes(phrase) ? i : -1)).filter((i) => i >= 0)
  if (found.length !== 1) throw new Error('需要重新核对选集原句 · ' + story.title)
  return { chapter: story.chapters[0].id, paragraph: found[0] }
}
export function responses(shorts, samplePlates) {
  const mending = 'hogsmeade-mending'
  const letter = 'owl-post'
  return [
    ['mending-gloves', mending, '给手套挪个洞', '手套上的两只耗子', 'side_story', gloves],
    ['dudley-reply', letter, '你当年在里头看见了什么', '达力的回信', 'side_story', reply],
    [
      'green-marble',
      letter,
      '信封里滚出一枚绿玻璃弹子',
      '一道裂缝',
      'illustration',
      '我把弹子转了一圈，厨房里的灯还亮着。',
    ],
    ['return-address', letter, '楼上，最小的那间卧室', '信封背面的地址', 'analysis', margin],
  ].map(([id, world, phrase, title, kind, body], i) => {
    const source = shorts.find((s) => s.id === world)
    const scene = sceneAt(source, phrase)
    const version = id + '-1'
    const images = samplePlates[version] || []
    return {
      id,
      world,
      version,
      worldTitle: source.title,
      parent: { id: world, version: source.version, ...scene },
      author: source.author,
      authorId: source.authorId,
      fandoms: source.fandoms,
      policy: source.policy,
      images,
      sample: true,
      kind,
      title,
      mode: id === 'dudley-reply' ? 'viewpoint' : 'extra',
      tags: [],
      cover: images[0]?.id || '',
      characters: id === 'dudley-reply' ? ['dudley'] : [],
      chapters: [{ id: 'text', title, body }],
      complete: true,
      ai: 'generated',
      excerpt: splitParagraphs(body).slice(0, 2).join('\n'),
      words: body.length,
      date: new Date(Date.UTC(2026, 11, 1, 3, 32 - i)).toISOString(),
    }
  })
}
