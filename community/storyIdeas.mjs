import { moodOf, tasteSources } from './readingTaste.mjs'

const hooks = {
  魔法: [
    '全城停电。只有我十二岁那年画在墙上的灯亮了。',
    '入学第三天，魔杖寄来一封信，申请更换主人。',
  ],
  一物两用: [
    '宗门大比，我师姐抽到一把只肯削梨的剑。她连夜去给对手改了个名。',
    '白天用来晾衣服的竹竿，到了夜里救下了全船的人。',
  ],
  寻踪: [
    '沿河去找一间茶馆。船夫见了我手里的地图，却把船钱退了。',
    '修复古画时，画师认出了画中人昨天才在院里栽下的树。',
  ],
  怪客上门: ['殡仪馆今天来了个退货的。他指着花圈上自己的名字，说字写错了。', '我把驱鬼的价目表挂上门，排在头一个的就是鬼。'],
  不可能的物证: ['那幅宋画拍了三千万。我在画里挤地铁。', '停电那晚，监控拍到了明天的失窃案。'],
  迟到的归还: [
    '老车站要拆了，我去取爷爷寄存的行李。站长牵出来一头牛。',
    '我八岁放丢的风筝，昨天落在了女儿的课桌上。背面多了一行字。',
  ],
  熟人间的默契: [
    '我妈的面馆开张，我雇了八个人去排队，我爸雇了二十个。妈只擀了两碗面。',
    '我没告诉爸爸今天回家，碗里却已经盛好了饭。',
  ],
}
function subject(book) {
  return moodOf(book) || book.entities?.find((e) => e.kind === 'theme')?.name || book.tags[0]
}

// Pick motifs from the same visible editions used for ranking. A prompt
// never incorporates reading history, a private excerpt or a person's name.
export function storyIdeas(feed, prefs, now, turn = 0) {
  const sources = prefs.paused ? [] : tasteSources(feed, prefs, now)
  const muted = new Set(sources.filter((s) => s.weight < 0).map((s) => subject(s.source)).filter(Boolean))
  const topics = new Map(),
    strengths = new Map()
  for (const { source, styles, weight } of sources.sort((a, b) => b.weight - a.weight)) {
    const topic = subject(source)
    if (weight < 0 || muted.has(topic)) continue
    for (const cue of styles) strengths.set(cue, (strengths.get(cue) || 0) + weight)
    if (!topic) continue
    const group = topics.get(topic) || { topic, title: source.title, weight: 0 }
    group.weight += weight
    topics.set(topic, group)
  }
  const choices = []
  for (const { topic, title } of [...topics.values()].sort((a, b) => b.weight - a.weight)) {
    const hasOpening = Object.hasOwn(hooks, topic)
    const pair = hasOpening
      ? hooks[topic]
      : [
          '想读一篇关于「' + topic + '」的短篇。从一场两人都想赢的比赛写起。',
          '写「' + topic + '」。把同一天写两遍，让第二个人说出第一个人没注意的事。',
        ]
    choices.push(pair.map((text) => ({ text, title, topic, prompt: !hasOpening })))
    if (choices.length === 3) break
  }
  const cues = [...strengths.keys()].sort((a, b) => strengths.get(b) - strengths.get(a)).slice(0, 3)
  const ideas = [0, 1].flatMap((i) => choices.map((pair) => pair[i]))
  const openers = ideas.filter(idea => !idea.prompt)
  // An invitation shows the actual opening the reader can edit. Keep genre
  // instructions in the form and never pass them off as a quotation.
  if (!openers.length) {
    for (const [text, art] of [
      [hooks.不可能的物证[0], 'heroes'],
      [hooks.魔法[0], 'market'],
      [hooks.熟人间的默契[0], 'table'],
      [hooks.不可能的物证[1], 'tomorrow'],
    ]) openers.push({ text, art })
  }
  return { ideas: [...new Set([openers[turn % openers.length], ...ideas, ...openers])], cues }
}
