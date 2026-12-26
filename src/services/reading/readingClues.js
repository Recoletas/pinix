// Literal leads, not assertions about identity. The reader may keep any other
// spelling by selecting it in the text. Never learn names from chapter titles.
const actor =
  /(?<=^|[，。！？：；、“”\s]|叫做?|门卫|保安|同事|掌门|祖师|店主|后来|看见|催|跟着|望向|告诉|遇见|等着|听见|和|与)(\p{Script=Han}{2,5}?)(?=说|问|道[：，。]|答|喊|叫|笑|低声|一[把个拍]|回头|转身|抬|把|将|拿|推|递|捡|提|摇头|望|走|跑|站|正|回到|从|朝|来到|在|和|与|点头|看|听|放|敲|的声音|没有|忽然|想起|打开|叫住|写下|接过|伸手)/gu
const address = /(?<=[“「『])([\p{Script=Han}]{2,3})(?=[，！？。])/gu
const named =
  /(?<=(?:我|他|她)叫|名叫|叫作|叫做|姓\p{Script=Han}，叫)(\p{Script=Han}{2,4})(?=$|[，。！？：；、“”\s])/gu
const honorific =
  /(?<=^|[，。！？：；、“”\s]|对|问|找|见|和|那位)(\p{Script=Han}{1,4}?)(先生|小姐|女士|教授|警官|师傅|医生)/gu
const translated =
  /(?<=^|[，。！？：；、“”\s]|叫|是|见|和|与)((?:(?![他她我你叫是与向见和跟从在])\p{Script=Han}){2,5}·\p{Script=Han}{1,5}?)(?=$|[，。！？：；、“”\s和与说在走的把将从向来问正到去])/gu
const place =
  /(?<=^|[，。！？；：“”\s]|推开|经过|走上|去了|进入|穿过|到|向|在|从|沿着|离开|回|回了|住进|去|[那这][座家间条栋]|了)((?:(?![把在的来到去向回和从是过进沿走开了拍您他她我你])\p{Script=Han}){1,5}?(?:市场|广场|车站|大道|公馆|码头|渡口|大厦|学院|书院|学校|旅馆|酒店|客栈|大街|公园|医院|教堂|剧院|书店|山门|城门|台|港|城|村|镇|路|街|宫|巷|桥|河|岛|楼|山|寺|站))(?=$|[，。！？：；、“”\s的里上下内外边前旁后口见有等时去来住发生开通站停遇])/gu
const common =
  /^(?:他们|她们|我们|你们|自己|来人|这人|众人|别人|大家|有人|男人|女人|孩子|老人|少年|少女|两人|对方|父亲|母亲|老板|客人|此时|现在|终于|突然|然后|只是|可惜|没有|原来|今天|昨天|明天|刚才|一直|转身|抬头|回头|低声|轻声|小声|大声|摇头|点头|一句|声音|门外|大门|出门|开门|房门|身后|眼前|这里|那里|还是|已经|一边|什么|怎么|为什么|仿佛|谁也|所有人|最后|于是|却又|直到|这样|这个|那个|果然|似乎|好像|其实|不过|可是|但是|隔街|铁门|马路|司机|麻烦|大伙|大家伙|头一个|铺面|前天|隔壁|邻居|后来|您好|开车|转头|房间|一会儿|以前)$|^[他她它我你这那一有把被从到向在等又先别正也再和了是]|[了是着过地得还都却也又才就只便没能要想会可该已不吗呢的很]$/u
const family =
  /^[王李张刘陈杨黄赵周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶方江杜戴夏钟田任姜范崔陆汪金石谭廖邹熊孟秦路白顾侯邵龙段雷史陶黎贺孔毛温莫严常文安乔易阮穆楚柳霍燕裴余齐季舒]/u

export function candidates(line, add) {
  for (const hit of line.matchAll(place)) {
    const word = hit[1]
    if (!common.test(word) && !/年|个月|小时|分钟|(?:电|柜|窗|平)台$|^\p{Script=Han}台$/u.test(word))
      add(word, 'place', 3)
  }
  for (const re of [translated, named]) {
    for (const hit of line.matchAll(re)) if (!common.test(hit[1])) add(hit[1], 'person', 4)
  }
  for (const re of [actor, honorific, address]) {
    for (const hit of line.matchAll(re)) {
      const base = hit[1].replace(/(?:先生|小姐|女士|教授|警官|师傅|医生)$/u, '')
      const word = base.length === 1 ? hit[1] + (hit[2] || '') : base
      if (
        word.length < 2 ||
        common.test(word) ||
        /[了着的走转说和道看向又正跟是就推去进抬开到在从]/u.test(word.slice(1))
      )
        continue
      if (re === honorific || (family.test(word) && word.length <= 3)) add(word, 'person', 3)
      else if (re === actor && word.length < 5) add(word, 'concept', 1)
    }
  }
}

// A correction made after rewinding cannot silently undo a later correction.
export function visibleClues(book, end) {
  const choices = new Map()
  for (const clue of (book.clues || [])
    .filter((c) => c.revealed <= end)
    .sort((a, b) => a.revealed - b.revealed)) {
    if (clue.kind === 'auto') choices.delete(clue.name)
    else choices.set(clue.name, clue)
  }
  return choices
}

// In-memory, bounded and scoped to one open decoding. Only full identical
// intervals may be reused. A partial interval is always analysed in its own right.
const cache = new WeakMap()
export async function* pieces(text, spans, signal, namesOnly = false) {
  if (!cache.has(text)) cache.set(text, { pages: new Map(), labels: new Map() })
  const { pages, labels } = cache.get(text)
  for (const [start, end] of spans) {
    let from = start
    while (from < end) {
      signal.throwIfAborted()
      const until = Math.min(end, text.blocks[text.locate(from) + 12]?.start ?? end)
      const key = from + ':' + until
      if (!pages.has(key) && !(namesOnly && labels.has(key))) {
        const body = await text.slice(from, until)
        signal.throwIfAborted()
        if (pages.size === 12) pages.delete(pages.keys().next().value)
        pages.set(key, body)
      }
      yield { from, body: pages.get(key), first: from === start, labels, key }
      from = until
    }
  }
}

export async function suggest(text, spans, signal) {
  const found = new Map()
  for await (const { from, body, labels, key } of pieces(text, spans, signal, true)) {
    if (!labels.has(key)) {
      const names = new Map()
      let offset = from
      const add = (name, kind, score) => {
        const last = names.get(name)
        names.set(name, {
          name,
          kind: last?.kind === 'place' ? 'place' : kind,
          score: score + (last?.score || 0),
          offset,
        })
      }
      for (const row of body.split('\n')) {
        if (!/^\s*第.{1,10}[章节卷回]/u.test(row)) candidates(row, add)
        offset += row.length + 1
      }
      if (labels.size === 256) labels.delete(labels.keys().next().value)
      labels.set(key, [...names.values()])
    }
    for (const item of labels.get(key)) {
      const prev = found.get(item.name)
      found.set(item.name, { ...item, score: item.score + (prev?.score || 0) })
    }
  }
  return [...found.values()]
    .filter((n) => n.score >= 2)
    .sort((a, b) => b.score - a.score || b.offset - a.offset)
}
