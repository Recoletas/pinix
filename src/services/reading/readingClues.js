import { atOffset } from './textIndex.js'
import { pieces } from './readingPositions.js'
import { localLines } from './readingAtlas.js'
// Literal leads, not assertions about identity. The reader may keep any other
// spelling by selecting it in the text. Never learn names from chapter titles.
const actor =
  /(?<=^|[，。！？：；、“”\s]|叫做?|门卫|保安|同事|掌门|祖师|店主|后来|看见|催|跟着|望向|告诉|遇见|等着|听见|和|与)(\p{Script=Han}{2,5}?)(?=见到|来了|来过|回来|冲着|说|问|道[：，。]|答|喊|叫|笑|低声|一[把个拍]|回头|转身|抬|把|将|拿|推|递|捡|提|摇头|望|走|跑|站|正|回到|从|朝|来到|在|和|与|点头|看|听|放|敲|的声音|没有|忽然|想起|打开|叫住|写下|接过|伸手)/gu
const address = /(?<=[“「『])([\p{Script=Han}]{2,3})(?=[，！？。])/gu
const named =
  /(?<=(?:我|他|她|我爸|我妈)叫|名叫|叫作|叫做|姓\p{Script=Han}，叫|祖师|掌门|亲传弟子)(\p{Script=Han}{2,4})(?=$|[，。！？：；、“”\s从把在向与都正])/gu
const honorific =
  /(?<=^|[，。！？：；、“”\s]|对|问|找|见|和|向|母亲|父亲|而|那位)(\p{Script=Han}{1,4}?)(先生|小姐|女士|教授|警官|师傅|医生|太太|师叔|师伯|师妹|师兄|道长|伯爵|男爵|公爵|侯爵|子爵)/gu
const translated =
  /(?<=^|[，。！？：；、“”\s]|叫|是|见|和|与)((?:(?![他她我你叫是与向见和跟从在])\p{Script=Han}){2,5}·\p{Script=Han}{1,5}?)(?=伯爵|公爵|男爵|侯爵|子爵|小姐|先生|女士|夫人|$|[，。！？：；、“”\s和与说在走的把将从向来问正到去朝望笑拿抬推站低看答喊]|递给|接过|带着|突然|正在)/gu
// Phonetic spellings need their own signal. Retain literal spellings: neither
// a common surname nor a shared title establishes that two people are the same.
const phoneticHint = /[斯尔德特伦莉恩芬维西娜姆诺格克拉亚欧菲伊伯塞莱巴吉马洛赛罗汤米卡蒂曼]/u
const phonetic =
  /(?<=^|[，。？：！；、“”「」\s见是对给把到的请跟让跟问叫找向和与从被看听替说有]|父亲|母亲|屠户|老管家|先生|太太|小弟|少爷|管家|厨子|园丁|小姐|男爵|工头|医生|女仆长?|看着|叫做?|名叫|冲着|望着|那位|老)([阿艾埃奥爱安昂巴贝柏班伯博宾本波佩帕普皮彭菲弗芬福法凡范冯维威沃瓦温旺韦伍丹达德戴迪顿丁杜登托汤泰特图坦塔廷唐内尼妮娜诺纳宁拉洛伦利丽莱雷罗露卢莉琳兰林朗勒鲁里理尔亚耶约伊尤雅叶英因娅玛米马麦摩梅蒙莫曼穆姆克卡凯科库昆康肯金基吉嘉洁格盖冈古戈霍亨海哈赫豪华森赛斯塞苏萨希谢夏肖齐乔琼杰简詹珍查卓朱修泽瑞芙欧蒂松瑟莎绍丝斐琪奇茨西恩李贾鲍夫加晓隆龙汉文捷涅兹佛丕索翰阔佳单俄谷彩钦舒彼费珊珀扎]{2,6}?)(?=$|[，。！？，：；“”、\s的说问笑将把朝在向从望推站走接叫点伸拿抬听看喊没也就还已是又跟道]|先生|医生|太太|小姐|师傅|老爷|少爷|副管家|大叔|大哥|姨妈|姐姐|哥哥|父亲|弟弟|低声|哈哈|爵士|男爵|伯爵)/gu
const office =
  /(?<=^|[，。！？：；、“”\s]|叫|请|问|是|见|那位)([\p{Script=Han}]{1,3}?(?:真人|仙官|仙君|禅师|尊者|剑尊|道长))/gu
const role = /我(?:爸|妈|哥|姐|弟|妹|爹|娘)(?!爸|妈|哥|姐|弟|妹)|访客|师父|师尊/gu
const spokenName = /(?<=问|喊|叫住|告诉|望向|看着)(\p{Script=Han}{2,3})(?=[：“，。”！])/gu
const place =
  /(?<=^|[，。！？；：“”\s]|推开|经过|走上|去了|进入|穿过|到|向|在|从|沿着|离开|回|回了|住进|去|[那这][座家间条栋]|了)((?:(?![把在的来到去向回和从是过进沿走开了拍您他她我你])\p{Script=Han}){1,5}?(?:市场|广场|车站|大道|公馆|码头|渡口|大厦|学院|书院|学校|旅馆|酒店|客栈|大街|公园|医院|教堂|剧院|书店|山门|城门|台|邮局|公寓|灯塔|车行|港|城|村|镇|路|街|宫|巷|桥|河|岛|楼|山|寺|站))(?=$|[，。！？：；、“”\s的里上下内外边前旁后口见有等时去来住发生开通站停遇找出])/gu
const common =
  /^(?:他们|她们|我们|你们|自己|来人|这人|众人|别人|大家|有人|男人|女人|孩子|老人|少年|少女|两人|对方|父亲|母亲|老板|客人|此时|现在|终于|突然|然后|只是|可惜|没有|原来|今天|昨天|明天|刚才|一直|转身|抬头|回头|低声|轻声|小声|大声|摇头|点头|一句|声音|门外|大门|出门|开门|房门|身后|眼前|这里|那里|还是|已经|一边|什么|怎么|为什么|仿佛|谁也|所有人|最后|于是|却又|直到|这样|这个|那个|果然|似乎|好像|其实|不过|可是|但是|隔街|铁门|马路|司机|麻烦|大伙|大家伙|头一个|铺面|前天|隔壁|邻居|后来|您好|开车|转头|房间|一会儿|以前)$|^[他她它我你这那一有把被从到向在等又先别正也再和了是]|[了是着过地得还都却也又才就只便没能要想会可该已不吗呢的很]$/u
const family =
  /^[王李张刘陈杨黄赵周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶方江杜戴夏钟田任姜范崔陆汪金石谭廖邹熊孟秦路白顾侯邵龙段雷史陶黎贺孔毛温莫严常文安乔易阮穆楚柳霍燕裴余齐季舒]/u

const namesWithMarker = [
  [/·/u, translated],
  [/叫|祖师|掌门|亲传弟子/u, named],
  [/真人|仙官|仙君|禅师|尊者|剑尊|道长/u, office],
]
export function candidates(line, add) {
  // Avoid scanning every character with contextual regexes when the necessary
  // suffix or marker is absent (notably middle dots and workplace titles).
  if (/[场站道馆头口厦院校店栈街园堂门台港城村镇路宫巷桥河岛楼山寺局寓塔行]/u.test(line))
    for (const hit of line.matchAll(place)) {
      const word = hit[1].replace(/^(?:名叫|叫作|叫做|名为)/u, '')
      if (word.length > 1 && !common.test(word) &&
        !/年|个月|小时|分钟|[与往着赶]|^(?:随后|刚刚|立刻|沿|全|整|两|那|这)|(?:[上下]楼|道路|[电柜窗平]台|实验台|工作台|木板台)$|^[零一二三四五六七八九十]+楼$|^\p{Script=Han}台$/u.test(word))
        add(word, 'place', 3)
    }
  for (const [hint, re] of namesWithMarker)
    if (hint.test(line))
      for (const hit of line.matchAll(re))
        if (!common.test(hit[1]) && !/^(?:名|现任|前任|一位|这位|那位)/u.test(hit[1]))
          add(hit[1], 'person', 4)
  if (/又名|本名|原名|绰号/u.test(line)) {
    const names = /(?:^|[，。！？；\s])([\p{Script=Han}]{2,3})(?:又名|本名|原名|绰号)([\p{Script=Han}]{2,4})(?=$|[，。！？；\s])/gu
    for (const [, name, other] of line.matchAll(names)) {
      if (!family.test(name) || common.test(name)) continue
      add(name, 'person', 4)
      // A named alias is a person candidate. It remains a separate entry
      // until the reader explicitly decides whether to merge the names.
      if (!common.test(other)) add(other, 'person', 3)
    }
  }
  // Kinship terms are searchable, but their speaker can change on every line.
  if (/问|喊|叫住|告诉|望向|看着/u.test(line))
    for (const hit of line.matchAll(spokenName))
      if (family.test(hit[1]) && !common.test(hit[1]) && !/[到说了的过来是]/u.test(hit[1]))
        add(hit[1], 'person', 2)
  for (const hit of line.matchAll(role)) add(hit[0], 'concept', 3)
  if (phoneticHint.test(line))
    for (const hit of line.matchAll(phonetic)) {
      const w = hit[1]
      if (common.test(w) || /^(?:斯文|吉利|罗马|巴黎|米兰|英格兰|温和)$|^(?:多谢|谢谢|比|提|而)|里$/u.test(w))
        continue
      if (!phoneticHint.test(w)) continue
      const next = line.slice(hit.index + w.length, hit.index + w.length + 3)
      const title = /^(?:男爵|伯爵|公爵|侯爵|子爵)/u.exec(next)?.[0]
      add(
        w + (title || ''),
        'person',
        w.length > 2 ||
          /(?:少爷|先生|小姐|园丁|管家|医生|小弟|女仆|厨子|工头|父亲|母亲)$/u.test(
            line.slice(Math.max(0, hit.index - 3), hit.index),
          ) ||
          /^(?:[说问答笑喊道]|先生|太太|医生|小姐|低声|大叔|副管家)/u.test(next)
          ? 3
          : 1,
      )
    }
  for (const re of [actor, honorific, address]) {
    if (re === address && !/[“「『]/u.test(line)) continue
    if (re === honorific && !/[生姐士授官傅太叔伯妹兄长爵]/u.test(line)) continue
    for (const hit of line.matchAll(re)) {
      const base = hit[1],
        word = base.length === 1 || /^[公侯伯子男]爵$/u.test(hit[2]) ? hit[0] : base
      if (
        word.length < 2 ||
        common.test(word) ||
        /^(?:不用|连|且|而|面前|可|跟|回|多谢|谢谢|劳烦|麻烦|张口|黄油|曾经|金光|石炭|石桌|什么|哪位|老男爵|学者|年轻|女士|小姐|小小|请|问|待|那|这|这位|大|老爷|温度)|[了着的走转说和道看向又正跟是就推去进抬开到在从]|[上下里前后边旁中口外内]$/u.test(
          word,
        )
      )
        continue
      // A title may follow an entire clause. Only its immediate surname can
      // stand alone here. Longer foreign spellings have their own boundary.
      if (re === honorific && (!family.test(base) || base.length > 3 || /[小二大]$/u.test(base))) continue
      if (re === honorific || (family.test(word) && word.length <= 3))
        add(
          word,
          'person',
          (re === address && !/^[，,]/u.test(line.slice(hit.index + hit[0].length))) ||
            (re === actor &&
              !/^(?:说|问|答|喊|叫|低声|笑|道|站在|推开|接过|写下|叫住)/u.test(
                line.slice(hit.index + hit[0].length),
              ))
            ? 1
            : 3,
        )
      else if (re === actor && word.length < 5) add(word, 'concept', 1)
    }
  }
}

// A correction made after rewinding cannot silently undo a later correction.
export function visibleClues(book, end, owner) {
  const choices = new Map()
  const known = (a, b) => b <= end && book.ranges.some(([from, to]) => from <= a && b <= to)
  for (const clue of (book.clues || [])
    .filter(
      (c) =>
        (!c.owner || c.owner === owner) &&
        c.revealed <= end &&
        known(c.start, c.end) &&
        (!c.peer || known(...c.peer)),
    )
    .sort((a, b) => a.revealed - b.revealed)) {
    if (clue.kind === 'auto') choices.delete(clue.name)
    else choices.set(clue.name, clue)
  }
  return choices
}

export async function suggest(text, spans, signal, lines = []) {
  const found = new Map()
  let tail = ''
  for await (const { page, first } of pieces(text, spans, signal)) {
    if (first) tail = ''
    if (page.prefix !== tail) {
      page.prefix = tail
      page.lines = localLines(page, tail, text)
    }
    for (const line of page.lines) lines.push(line)
    tail = (tail + page.body).slice(-112)
    if (!page.labels) {
      const { from, body } = page
      const names = new Map()
      let offset = from
      const add = (name, kind, score) => {
        const last = names.get(name)
        names.set(name, {
          name,
          kind: kind === 'concept' && last ? last.kind : kind,
          score: score + (last?.score || 0),
          offset,
        })
      }
      // Adjacent duplicate paragraphs count as hits, but are one naming context.
      let previous
      for (const row of body.split('\n')) {
        if (row !== previous && !/^\s*第.{1,10}[章节卷回]/u.test(row)) candidates(row, add)
        previous = row
        offset += row.length + 1
      }
      page.labels = [...names.values()]
    }
    for (const item of page.labels) {
      const prev = found.get(item.name)
      found.set(item.name, {
        ...item,
        kind: item.kind === 'concept' && prev ? prev.kind : item.kind,
        score: item.score + (prev?.score || 0),
      })
    }
  }
  const start = text.chapters[atOffset(text.chapters, (spans.at(-1)?.[1] || 0) - 1)]?.offset ?? 0
  return [...found.values()]
    .filter((n) => n.score >= 2)
    .sort((a, b) => rank(b) - rank(a) || b.offset - a.offset)
  function rank(item) {
    return Math.sqrt(item.score) + (item.kind === 'person' ? 1 : 0) + (item.offset >= start ? 3 : 0)
  }
}
