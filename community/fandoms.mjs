// Shared by discovery, authoring and the server. A fandom has no owner,
// text, permissions or synthetic "first chapter".
const catalog = [
  [
    '哈利·波特',
    ['HP', 'Harry Potter', '哈利波特', '哈利波特系列', '哈利波特魔法世界'],
    '文学',
    '毕业二十年后，一封猫头鹰寄错的分院通知书又回到了寄件人手里。',
  ],
  [
    '名侦探柯南',
    ['柯南', 'Detective Conan', '名探偵コナン'],
    '动漫',
    '那张合影是案发当天拍的。照片里的人却都记得，那天下了一整天的雨。',
  ],
  [
    '三体',
    ['地球往事三部曲', 'Three Body Problem', 'The Three-Body Problem'],
    '文学',
    '冬眠中心的失物招领处，今天来了一位两百年前的失主。',
  ],
  ['原神', ['Genshin Impact', 'Genshin'], '游戏', '旅行商人发现，委托单上的七个地址都指向同一间屋子。'],
  ['红楼梦', ['石头记', '紅樓夢'], '文学', '大观园封门前一晚，有人来赎一把从未典当过的扇子。'],
  [
    '魔戒',
    ['指环王', 'The Lord of the Rings', 'LOTR'],
    '文学',
    '夏尔的地图上多了一条路，只有回乡的人才看得见。',
  ],
  [
    '星球大战',
    ['星战', 'Star Wars'],
    '影视',
    '修理铺收到了一台老式机器人。它开口报出的坐标，属于一颗已经消失的行星。',
  ],
  [
    '西游记',
    ['西遊記', 'Journey to the West'],
    '文学',
    '取经人走后，那个替他们看马的小伙计第二天又见到了白马。',
  ],
  ['盗墓笔记', ['盗笔', '盜墓筆記'], '文学', '老照片翻到背面，冲印日期是明天。'],
  [
    '排球少年！！',
    ['排球少年', 'Haikyuu', 'Haikyu!!'],
    '动漫',
    '毕业赛前，替补席上多出了一件谁也没穿过的旧球衣。',
  ],
  [
    '崩坏：星穹铁道',
    ['崩铁', '星穹铁道', 'Honkai Star Rail'],
    '游戏',
    '列车停在一座废弃车站。广播里念出的，只有一位乘客的名字。',
  ],
  ['神探夏洛克', ['Sherlock BBC', 'BBC Sherlock'], '影视', '贝克街收到一张没有字的明信片，邮戳来自楼下。'],
]
export const fandomKey = (value) =>
  String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·・:!《》]/gu, '')
const index = new Map()
export const circles = catalog.map(([name, aliases, category, prompt]) => {
  for (const term of [name, ...aliases]) index.set(fandomKey(term), name)
  return { name, aliases, category, prompt }
})
export function fandomName(value) {
  const name = String(value)
    .normalize('NFKC')
    .trim()
    .replace(/^《(.+)》$/u, '$1')
    .replace(/\s+/gu, ' ')
  if (!/[\p{L}\p{N}]/u.test(name) || name.length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)) return ''
  return index.get(fandomKey(name)) || name
}
export function fandomList(values) {
  const names = new Map()
  for (const raw of values) {
    const name = fandomName(raw)
    if (name && !names.has(fandomKey(name))) names.set(fandomKey(name), name)
  }
  return [...names.values()]
}
export function matchesFandom(name, query) {
  const q = fandomKey(query)
  return (
    fandomKey(name).includes(q) ||
    Boolean(circles.find((c) => c.name === name)?.aliases.some((a) => fandomKey(a).includes(q)))
  )
}
export const circleLink = (name) => ({ name: 'fandom', params: { name } })
export const isVisual = (kind) => ['illustration', 'comic'].includes(kind)
export const isCircleRoot = (row) =>
  !row.world && (row.kind === 'world' || (row.fandoms?.length > 0 && isVisual(row.kind)))
