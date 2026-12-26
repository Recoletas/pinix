import { sampleArt, winterBells } from './sampleArt.mjs'
import { splitParagraphs } from '@pinax/core/contracts/communityPublication'

// Resolve each editorial reference against the published text at build time.
export function citation(chapter, words) {
  const lines = splitParagraphs(chapter.body)
  const matches = lines.flatMap((line, i) => line.includes(words) ? [i] : [])
  if (matches.length !== 1) throw Error(chapter.title + ' · 请核对原句「' + words + '」')
  const paragraph = matches[0]
  return { chapter: chapter.id, paragraph, quote: lines[paragraph] }
}

// Original, illustrative copy for the local sampler only. No manuscript data.
export const samplePolicy = { fork: true, ai: true, export: true, tavern: true }
export const sample = [
  {
    id: 'winter',
    title: '铅青时分',
    kind: 'world',
    author: '冬城试读室',
    map: sampleArt.map,
    caption: '尼伯城 · 冬季来信',
    cover: sampleArt.cover,
    tags: ['工业奇幻', '群像'],
    excerpt:
      '十二月的最后一天，有人送来一只不走的钟。\n母亲让我把它送回去。她说，城里还没有穷到要卖时间的地步。',
    chapters: [
      {
        id: 'bells',
        title: '一封退信',
        body: `十二月的最后一天，有人送来一只不走的钟。
母亲让我把它送回去。她说，城里还没有穷到要卖时间的地步。
“可他们付过钱了。”
“那就连钱一块儿退。”
李维德把钟塞进大衣，两手托着底座，慢慢地走过结了冰的运河。大衣在胸前鼓起一个四方的包，迎面来的熟人都笑话他。
从北桥望过去，玻璃顶棚底下已经亮起十几盏煤气灯。早点摊子的炉火烧得旺，棚顶的雪就沿着铸铁的肋骨，一根一根地化开。
他本想抄近道穿过市场。${winterBells.corner}
${winterBells.again}
卖栗子的老头从铁锅后面直起腰来。隔着一层白汽，他先看了看李维德，又看了看远处塔楼上那两根纹丝不动的针。
${winterBells.vendor}
“我还没说我要去哪儿呢。”
“钟表街十七号。趁他还没走，快去吧。”`,
      },
      {
        id: 'letters',
        title: '钟表街十七号',
        body: `门没有上锁，门上的铜铃也没有响。
柜台后面坐着一个穿黑礼服的老头，手里捏着一张小小的邮票。李维德把钟放下的时候，他正要伸舌头去舔它。
“温斯顿先生？”
“嘘。”
他把邮票贴好，又用拇指甲仔细压平四个角。那是一只厚实的牛皮纸信封，收信人的名字已经被水洇开了。
“你来得正好，帮我把这封信捎到邮局吧。”
李维德指了指信封上那枚紫色的戳子。
“这是一封退信，先生。”
“嗯。他上回没有收到。”
“退回来的理由是查无此人。”
老头从鼻梁上摘下眼镜。
“小伙子，你今年多大了？”
“十一。”
“那就对了。四十年前他们去找你的时候，确实还没有你。”`,
      },
    ],
    objects: [
      {
        id: 'li',
        kind: 'person',
        name: '李维德',
        text: '十一岁。替家里送钟，怕冷，走路时喜欢抄近道。',
        at: '',
        aliases: ['小伙子'],
      },
      {
        id: 'chestnut',
        kind: 'person',
        name: '卖栗子的老人',
        text: '天刚亮就守在玻璃市场的铁锅旁。蒸汽腾起来时，他要直起身才能看清桥面。',
        at: 'bells',
        aliases: [],
      },
      {
        id: 'wen',
        kind: 'person',
        name: '温斯顿',
        text: '钟表街十七号的老人，写信时喜欢用指甲压平邮票的四个角。',
        at: 'letters',
        aliases: [],
      },
      {
        id: 'bridge',
        kind: 'place',
        name: '北桥',
        text: '运河上游的铁桥，向东能看见市场。',
        at: 'bells',
        x: 32,
        y: 8,
      },
      {
        id: 'market',
        kind: 'place',
        name: '玻璃市场',
        text: '生铁支架上的玻璃拱顶，清早就能买到热栗子。',
        at: 'bells',
        x: 48,
        y: 50,
      },
      {
        id: 'shop',
        kind: 'place',
        name: '钟表街十七号',
        text: '门上挂着一只不响的铜铃。',
        cite: '门没有上锁',
        at: 'letters',
        x: 39,
        y: 70,
      },
      {
        id: 'ring',
        kind: 'event',
        name: '停钟报时',
        text: '在市场转角，停走的钟敲了三下。',
        at: 'bells',
        related: ['li', 'market'],
      },
      {
        id: 'post',
        kind: 'event',
        name: '退信',
        text: '温斯顿请李维德代为寄信。',
        cite: '帮我把这封信捎到邮局',
        at: 'letters',
        related: ['li', 'wen', 'shop'],
      },
    ],
    facts: [
      { id: 'f1', subject: 'li', at: 'bells', text: '抱着停钟穿过运河。', knownBy: ['li'] },
      {
        id: 'f2',
        subject: 'wen',
        object: 'li',
        at: 'letters',
        text: '温斯顿说，四十年前就有人去找李维德。',
        cite: '四十年前他们去找你的时候',
        knownBy: ['li', 'wen'],
      },
    ],
  },
  {
    id: 'watch',
    title: '钟表匠的一生',
    author: '北岸',
    kind: 'side_story',
    tags: ['平行世界', '短篇'],
    characters: ['li'],
    fork: 'bells',
    paragraph: 11,
    excerpt:
      '李维德后来确实成了一个很好的钟表匠。\n每年冬天，他都会收到一封来自王都的信。他一次也没有拆开过。',
    chapters: [
      {
        id: 'short',
        title: '钟表匠的一生',
        body: `李维德后来确实成了一个很好的钟表匠。
他在钟表街开了一家很小的铺子，娶了面包房老板的女儿，有两个孩子。每年冬天，他都会收到一封来自王都的信。他一次也没有拆开过。
铺子里的钟一天要上两次发条。早晨那一次他自己来，晚上那一次留给女儿。
孩子只有站在椅子上才能够到最上面一排。她总是把一只脚踩在椅背上，腾出一只手去摸柜顶那口装饼干的铁盒。
“这里面为什么全是信？”
“因为饼干都叫你吃完了。”
“你知道我说的不是这个。”
那年冬天，邮差把最后一封信送到了铺子里。信封上贴的是一张早就不再发行的绿邮票。女儿把它搁在柜台中央，去里间叫父亲。
李维德没有应声。
她替父亲把信拆开。信纸很薄，正反面都是空的。她又拆了第二封，第三封，直到铁盒里一张信封也没有剩下。
挂钟开始报时。七十二只钟，先后差了不到半秒。
就在那半秒钟里，她听见椅子腿在地砖上拖了一下。
有人踮起脚，轻轻把一块饼干放回了铁盒。`,
      },
    ],
    diff: ['李维德留在钟表街，接手了那间铺子。'],
  },
  {
    id: 'dawn',
    title: '尼伯城，晨雾散尽之前',
    author: '河岸印刷所',
    kind: 'illustration',
    cover: sampleArt.cover,
    tags: ['城市绘景', '铜版画'],
    excerpt: '玻璃穹顶刚映出第一缕日光，河上的灯还没有熄。',
    chapters: [
      {
        id: 'print',
        title: '尼伯城，晨雾散尽之前',
        body: '玻璃穹顶刚映出第一缕日光，河上的灯还没有熄。\n我把钟楼和桥头那只报时钟留在了同一张画里。站在北岸的台阶上，恰好可以同时看清两张钟面。',
      },
    ],
  },
  {
    id: 'rest',
    title: '吉奥娜的休息日',
    author: '星期三面包房',
    kind: 'side_story',
    tags: ['公馆日常', '短篇'],
    excerpt:
      '吉奥娜决定今天一句话也不说。\n这是她在早晨六点钟做出的决定。\n六点零三分，她发现亚伯又把装煤的铲子拿去翻煎蛋了。',
    chapters: [
      {
        id: 'morning',
        title: '吉奥娜的休息日',
        body: `吉奥娜决定今天一句话也不说。
这是她在早晨六点钟做出的决定。
六点零三分，她发现亚伯又把装煤的铲子拿去翻煎蛋了。
她把铲子夺过来，指指铲子，又指指煤桶。
亚伯恍然大悟。
“你也要一个？我这就去洗。”
吉奥娜张了张嘴。
靠窗坐着的李维德忽然从椅子上跳下去，拿起桌上的面包，三两步跑到炉子边，把那只煎蛋稳稳当当地接住了。
“谢谢。”吉奥娜说。
她重新看了一眼厨房里的挂钟。
明天再试吧。`,
      },
    ],
  },
  {
    id: 'riddle',
    title: '为什么只有街角那只钟响了？',
    author: '末班渡船',
    kind: 'analysis',
    tags: ['细读', '钟表'],
    fork: 'bells',
    paragraph: 6,
    excerpt: '我把小贩说话前后的动作又读了一遍。他先看的是孩子，后来才抬头看塔楼。',
    chapters: [
      {
        id: 'one',
        title: '为什么只有街角那只钟响了？',
        body: '我把小贩说话前后的动作又读了一遍。他先看的是孩子，后来才抬头看塔楼。\n如果钟声是从塔楼传来的，他会先低头去看一个孩子吗？\n更奇怪的是，他知道那只钟要去哪儿。我怀疑这条街上的每个人都送过同一只钟。',
      },
    ],
  },
  {
    id: 'prompt',
    title: '给四十年后的陌生人写封信',
    author: '冬城试读室',
    kind: 'prompt',
    tags: ['接写', '书信'],
    excerpt: '邮局只肯给你一张邮票，信封里至多装得下十个字。',
    chapters: [
      {
        id: 'idea',
        title: '给四十年后的陌生人写封信',
        body: '邮局只肯给你一张邮票，信封里至多装得下十个字。\n写一封会被退回来的信吧。',
      },
    ],
  },
]
