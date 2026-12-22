import { editions, samplePlates } from '../../community/sampler.mjs'
import { archiveAt, splitParagraphs } from '../../community/content.mjs'
import coins from '../../public/three-coins.webp'
import market from '../../public/winter-market.webp'
import city from '../../public/winter.webp'
import marble from '../../public/green-marble.webp'
import windowScene from '../../public/mending-window.webp'
import { reply, gloves, margin } from '../../community/letters.mjs'

const edition = (id) => editions.find((e) => e.id === id)
const picture = (src, title, alt, caption, artist = 'Pinix 选集') => ({ src, title, alt, caption, artist })
const counter = edition('three-coins')
const counterArt = picture(
  coins,
  counter.title,
  '织补店的黄铜台灯下，一只橘红色袜子旁放着三枚硬币。',
  counter.chapters[0].body,
  counter.author,
)
const marbleArt = picture(
  marble,
  '一道裂缝',
  '光从楼梯的缝隙照进来，绿色玻璃弹子里映出一扇亮灯的窗。',
  '我把弹子转了一圈，厨房里的灯还亮着。',
)
const bridge = samplePlates['winter-1'][0]
const marketArt = picture(market, bridge.caption, '尼伯城玻璃市场，雪正沿着铁架融化。', '', '冬城试读室')

function fromSample(id, chapter = 0) {
  const book = edition(id)
  const piece = book.chapters[chapter]
  // Search the public catalogue. Raw sampler tags may name a character first revealed in the story.
  const names = (object) => [object.name, ...(object.aliases || [])]
  const cast = archiveAt(book, () => false).objects
  const hidden = (book.objects || []).filter((o) => !cast.some((v) => v.id === o.id)).flatMap(names)
  const topics = book.tags.filter((tag) => !hidden.some((name) => tag.includes(name)))
  return {
    id: chapter ? piece.id : id,
    title: piece.title,
    author: book.author,
    world: book.fandoms?.join(' × ') || edition(book.world).title,
    tags: [...topics, ...cast.flatMap(names)],
    body: piece.body,
    extract: book.excerpt,
  }
}

const socks = {
  ...fromSample('hogsmeade-mending'),
  form: '短篇',
  cover: picture(windowScene, '织补店的橱窗', '暮色中的织补店，橱窗里悬着一只橘红色袜子。'),
  opening: '在霍格莫德开织补店的第八个年头，我第一次接到一笔退货。',
  extract: '“多比付了三个纳特，”他说，“是请您把洞往旁边挪一挪。”',
  art: counterArt,
  links: [['gloves', '女巫进店以后']],
}
const cupboard = {
  ...fromSample('owl-post'),
  form: '书信',
  cover: marbleArt,
  links: [
    ['reply', '达力收到信的那天'],
    ['address', '重读这封信'],
  ],
}
const winterCover = picture(city, '尼伯城', '冬日的尼伯城，结冰的运河旁亮着灯火。', '', '河岸印刷所')
const winter = {
  ...fromSample('winter'),
  form: '连载节选',
  cover: winterCover,
  series: '铅青时分',
  number: '第一章',
  art: marketArt,
  after: bridge.after,
  links: [
    ['letters', '下一章'],
    ['riddle', '读者视角'],
  ],
}

export const features = [socks, winter, cupboard]
const pieces = [
  ...features,
  {
    ...fromSample('winter', 1),
    number: '第二章',
    form: '连载节选',
    series: winter.series,
    cover: winterCover,
    extract: '门没有上锁，门上的铜铃也没有响。\n柜台后面坐着一个穿黑礼服的老头，手里捏着一张小小的邮票。',
    links: [['watch', '另一种结局']],
  },
  { ...fromSample('watch'), form: '平行故事', original: 'winter', links: [['riddle', '回看钟声']] },
  { ...fromSample('riddle'), form: '短评', original: 'winter', links: [['letters', '回到正篇']] },
  {
    id: 'gloves',
    title: '手套上的两只耗子',
    form: '续写',
    original: socks.id,
    author: 'Pinix 选集',
    body: gloves,
    extract: '“左手还是右手？”我问。\n女巫把两只手背到身后。\n“有区别吗？”',
  },
  {
    id: 'reply',
    title: '达力的回信',
    form: '另一视角',
    original: cupboard.id,
    author: 'Pinix 选集',
    body: reply,
    extract: splitParagraphs(reply).slice(0, 3).join('\n'),
    art: marbleArt,
    links: [['address', '重读这封信']],
  },
  {
    id: 'address',
    title: '信封背面的地址',
    form: '短评',
    original: cupboard.id,
    author: 'Pinix 选集',
    body: margin,
    extract: splitParagraphs(margin)[0],
  },
  // More of the public sampler can be found through search without competing with the three lead stories.
  ...editions
    .filter((e) => e.kind === 'world' && !features.some((p) => p.id === e.id))
    .map((e) => ({ ...fromSample(e.id), form: '短篇' })),
  { ...fromSample('rest'), form: '日常' },
]
export const stories = Object.fromEntries(pieces.map((p) => [p.id, p]))
export const series = pieces.filter((s) => s.series)
for (const story of pieces) {
  if (story.original) story.world = stories[story.original].world
  story.lines = splitParagraphs(story.body)
  story.count = story.body.replace(/\s/g, '').length
}
export const catalogue = pieces.filter((p) => !p.original && (!p.series || p === series[0]))
export const read = (id) => '/read/' + id
