import { pictureAnchor } from '@pinax/core/contracts/communityPictures'
import { sampleArt } from '../sampleArt.mjs'
import { samplePolicy } from '../sample.mjs'
import { sections } from './texts.mjs'

// A location in the collated edition is always a unique passage in one named section.
// A hidden section never supplies prose, even for a point already on the map.
function edition({ key, parts, book, source, art, image, archive, facts, ...work }) {
  const chapters = parts.map(([id, title], i) => ({
    id, title, body: sections[key][i].join('\n'),
  }))
  function locate(index, words) {
    const lines = sections[key][index]
    const matches = lines.flatMap((line, i) => line.includes(words) ? [i] : [])
    if (matches.length !== 1) throw Error(work.title + ' · 请核对原句「' + words + '」')
    const paragraph = matches[0]
    return { chapter: chapters[index].id, paragraph, quote: lines[paragraph] }
  }
  const [caption, width, height] = art
  const [index, words, links] = image
  const { chapter, paragraph: after } = locate(index, words)
  const objects = archive.map(([kind, id, name, text, section, phrase, extra]) => ({
    kind, id, name, text, at: section < 0 ? '' : chapters[section].id,
    citation: locate(Math.max(0, section), phrase), ...extra,
  }))
  const id = work.id
  return {
    ...work, version: id + '-1', world: id, worldTitle: work.title, kind: 'world',
    authorId: 'sample-' + id, ai: 'human', sample: true, mode: 'free', complete: true,
    facts: facts.map(({ cite, ...fact }) => ({
      ...fact,
      paragraph: locate(chapters.findIndex(c => c.id === fact.at), cite).paragraph,
    })),
    parent: null, chapters, objects, characters: objects.filter(o => o.kind === 'person').map(o => o.id),
    policy: { ...samplePolicy, tavern: false }, words: chapters.reduce((sum, c) => sum + c.body.length, 0),
    cover: sampleArt[key],
    credit: book + '。' + source + '。' + caption + '（公有领域）。',
    images: [{
      id: sampleArt[key], placement: id + '-art', chapter, after, links, width, height, caption,
      anchor: pictureAnchor(sections[key][index], after),
    }],
  }
}

const snow = edition({
  id: 'classic-pass', key: 'rivers', title: '林教头风雪山神庙', author: '施耐庵',
  date: '2026-12-02T02:00:00.000Z', tags: ['水浒传', '武侠', '章回'],
  book: '《水浒传》节选', source: '据分回本第九回转简，按场景分三节，节题另拟',
  setting: '沧州东门外十五里 · 隆冬',
  parts: [['road','沽酒'], ['shelter','夜宿'], ['door','庙门外']],
  excerpt: '「却不害我，倒与我好差使，正不知何意？」',
  map: sampleArt.passRoute,
  art: ['明 · 戴进《雪归图》｜大都会艺术博物馆',1074,1850],
  image: [0,'那雪正下得紧',['lin','temple','wine']],
  archive: [
    ['person','lin','林冲','天王堂看守，奉命与老军交割。',-1,'管营叫唤林冲',{aliases:['林教头'],reveals:[
      {at:'road',text:'刚接管草料场，提着借来的大葫芦去打酒。'},
      {at:'shelter',text:'挑着絮被和酒葫芦，在山神庙里过夜。'},
      {at:'door',text:'听出檐下三人的声音，移开石头，挺枪出门。'},
    ]}],
    ['person','li','李小二','在营外开店，听说调任，劝林冲别疑心。',0,'李小二道：「这个差使'],
    ['person','keeper','老军','把火盆和葫芦留给了新来的看守。',0,'老军指壁上'],
    ['person','lu','陆虞候','林冲隔着庙门辨出的三人之一。',2,'一个是陆虞候'],
    ['place','yard','草料场','东门外十五里。黄土墙，两扇大门。',-1,'十五里有座大军草料场',{x:24,y:61}],
    ['place','temple','山神庙','草料场向东约半里，去市井的路上经过。',0,'看见一所古庙',{x:45,y:35}],
    ['place','inn','酒店','市井篱笆里，老军常来沽酒。',0,'见篱笆中',{x:79,y:58}],
    ['event','wine','林冲沽酒','出门打酒，先在半路见到一座古庙。',0,'看见一所古庙',{related:['lin','temple','inn','gourd']}],
    ['event','roof','雪压草厅','林冲回到草料场，摸出一条絮被。',1,'被雪压倒了',{related:['yard','lin']}],
    ['event','fire','门外说话','林冲原要去救火。庙门推不开，来人便立在檐下说话。',2,'却被石头靠住了',{related:['temple','lin','stone','lu']}],
    ['concept','gourd','大葫芦','挂在草厅壁上，酒店主人认得它。',0,'你认得这个葫',{related:['keeper','inn']}],
    ['concept','stone','门边的石头','林冲掩门后，把一块大石头拨来抵门。',1,'拨将过来靠了门',{related:['temple']}],
  ],
  facts: [
    {id:'guest',subject:'li',cite:'安排几杯酒请林冲',object:'lin',at:'road',text:'李小二设酒相送，劝林冲宽心。',knownBy:['li','lin']},
    {id:'guide',subject:'keeper',cite:'投东大路去二三里',object:'lin',at:'road',text:'老军为林冲指明买酒的去路。',knownBy:['keeper','lin']},
    {id:'plot',subject:'lu',cite:'一个是陆虞候',object:'lin',at:'door',text:'陆虞候谋害林冲，声音被他听出。',knownBy:['lin','lu']},
  ],
})

const feast = edition({
  id:'classic-feast', key:'heroes', title:'煮酒论英雄', author:'罗贯中',
  date:'2026-12-02T01:50:00.000Z', tags:['三国演义','权谋','章回'],
  book:'《三国志演义》第二十一回节选', source:'转简，按场景分三节，节题另拟',
  setting:'汉末 · 许都 · 青梅初结',
  parts:[['garden','后园浇菜'],['table','小亭对坐'],['brothers','席散以后']],
  excerpt:'「玄德学圃不易。」玄德方才放心，答曰：「无事消遣耳。」',
  art:['元 · 佚名《龙与山水》｜大都会艺术博物馆',1500,1126],
  image:[1,'酒至半酣',['dragon','cao','liu']],
  archive:[
    ['person','liu','刘备','字玄德。每日亲自给后园的菜浇水。',-1,'玄德也防',{aliases:['玄德','使君'],reveals:[
      {at:'garden',text:'被曹操一句话吓得面如土色，到了后园才放心。'},
      {at:'table',text:'曹操点到自己的名字时，手里的匙箸掉到了地上。'},
      {at:'brothers',text:'席散后才向关、张解释种菜和失箸的用意。'},
    ]}],
    ['person','cao','曹操','丞相，邀刘备入后园饮酒。',-1,'玄德也防',{aliases:['丞相'],related:['liu'],reveals:[{at:'table',text:'指过刘备又指自己。听了惧雷的解释，不再起疑。'}]}],
    ['person','guan','关羽','与张飞持剑入园，先看见两人对坐。',2,'见两个人撞入',{aliases:['云长']}],
    ['person','zhang','张飞','等到席散，才问刘备为何惊慌。',2,'玄德以落箸事'],
    ['place','pavilion','后园小亭','亭中备下青梅和煮酒。',0,'随至小亭'],
    ['event','invite','青梅邀客','说完望梅止渴的往事，曹操邀刘备同饮。',0,'今见此梅',{related:['pavilion','cao','liu','plum']}],
    ['event','thunder','雷声落箸','先听见自己的名字，后有雷声。',1,'手中所执匙箸',{related:['liu','cao','pavilion','sticks']}],
    ['event','explain','出园解疑','刘备将席间的事说给关羽、张飞听。',2,'玄德以落箸事',{related:['liu','guan','zhang']}],
    ['concept','plum','青梅','行军缺水时指给将士看的梅林，和眼前的梅子。',0,'适见枝头梅子青青'],
    ['concept','dragon','龙','曹操从龙的隐现说到人的进退。',1,'酒至半酣'],
    ['concept','sticks','匙箸','刘备俯身拾箸，用雷声解释失手。',1,'手中所执匙箸'],
  ],
  facts:[
    {id:'supper',subject:'cao',cite:'故邀使君小亭一会',object:'liu',at:'garden',text:'曹操请刘备赴小亭之约。',knownBy:['cao','liu']},
    {id:'choice',subject:'cao',cite:'惟使君与操耳',object:'liu',at:'table',text:'曹操只认刘备和自己是英雄。',knownBy:['cao','liu']},
    {id:'reason',subject:'liu',cite:'故借惧雷以掩饰之耳',object:'sticks',at:'brothers',text:'刘备自述借惧雷掩饰失惊。',knownBy:['liu','guan','zhang']},
  ],
})
const spring = edition({
  id:'classic-valley', key:'spring', title:'桃花源记', author:'陶渊明',
  date:'2026-12-02T01:40:00.000Z', tags:['古文','山水','游记'],
  book:'《古文观止》卷七', source:'转简，调整分段、标点并校正脱误',
  setting:'晋太元中 · 武陵溪上',
  parts:[['creek','桃花源记']],
  excerpt:'缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树。',
  map:sampleArt.valleyRoute,
  art:['刘度《桃花源图》｜克利夫兰艺术博物馆',777,1990],
  image:[0,'豁然开朗',['village','boatman','passage']],
  archive:[
    ['person','boatman','渔人','武陵人，以捕鱼为业。',-1,'武陵人捕鱼为业',{reveals:[{at:'creek',text:'出山时沿途作了记号。再随郡中人去，竟迷了路。'}]}],
    ['person','villagers','村人','自述先人避秦乱入山，和外界隔绝。',0,'自云先世避秦时乱'],
    ['person','prefect','太守','听完渔人讲述，随即派人同往。',0,'诣太守说如此'],
    ['person','liu','刘子骥','南阳人，听说后欣然计划前往。',0,'南阳刘子骥'],
    ['place','river','武陵溪','渔人沿溪行舟的水路。',-1,'缘溪行',{x:19,y:61}],
    ['place','forest','桃花林','夹岸数百步，到水源处便是尽头。',0,'落英缤纷',{x:40,y:43}],
    ['place','passage','山口','离船入山，起初只能容一人通过。',0,'山有小口',{x:59,y:27}],
    ['place','village','村落','田池、桑竹、交错的田间小路。',0,'豁然开朗',{x:79,y:54}],
    ['event','visit','留客','各家轮流招待渔人，打听外面的事。',0,'各复延至其家',{related:['village','boatman','villagers']}],
    ['event','lost','重寻','太守派人同行，照着旧记号再走，没找到路。',0,'寻向所志',{related:['river','boatman','marks','prefect']}],
    ['concept','marks','路标','出山时，渔人在回程各处留下的记号。',0,'处处志之'],
  ],
  facts:[
    {id:'report',subject:'boatman',cite:'诣太守说如此',object:'prefect',at:'creek',text:'渔人到郡里，向太守说起山中所见。',knownBy:['boatman','prefect']},
    {id:'secret',subject:'villagers',cite:'不足为外人道也',object:'boatman',at:'creek',text:'辞行时，村人请渔人不要对外人说起。',knownBy:['boatman','villagers']},
  ],
})
const cricket = edition({
  id:'classic-cricket', key:'lo', title:'促织', author:'蒲松龄',
  date:'2026-12-02T01:30:00.000Z', tags:['聊斋志异','志怪','古文'],
  book:'《聊斋志异》选篇', source:'转简，按场景分三节，节题另拟',
  setting:'宣德年间 · 华阴县',
  parts:[['paper','纸上寻虫'],['wall','墙隅'],['fight','斗虫']],
  excerpt:'帘动，片纸抛落。拾视之，非字而画。',
  art:['南宋 · 佚名《竹虫图》｜克利夫兰艺术博物馆',1500,1423],
  image:[0,'青项金翅',['cheng','insect']],
  archive:[
    ['person','cheng','成名','屡试不中的读书人，被报充里正。',-1,'邑有成名者',{reveals:[
      {at:'paper',text:'照着妻子带回的画去寺后找虫，得了一只青项金翅的促织。'},
      {at:'wall',text:'在墙角捉到一只黑赤色的小虫，犹豫是否送去应差。'},
      {at:'fight',text:'献虫之后得免里正之役。'},
    ]}],
    ['person','wife','成妻','带钱向驼背巫求卜，拿回一张画。',0,'成妻纳钱案上'],
    ['person','boy','成子','九岁，趁父亲不在，偷偷掀开养虫的盆。',1,'成有子九岁',{reveals:[{at:'fight',text:'过了一年多才恢复精神，自己说曾化作促织。'}]}],
    ['person','youth','少年','养了一只斗虫，取名蟹壳青。',2,'自名“蟹壳青”'],
    ['place','tomb','寺后古陵','乱石之间，景象与纸上的画相似。',0,'有古陵蔚起'],
    ['place','corner','墙隅','那只黑赤色的小虫伏在墙上。',1,'折过墙隅'],
    ['event','find','按图索虫','从殿阁认出寺院，成名循古陵找到了乱石。',0,'有古陵蔚起',{related:['cheng','wife','sketch','tomb']}],
    ['event','open','开盆','孩子偷偷开盆，促织跳了出去。',1,'窃发盆',{related:['boy','insect']}],
    ['event','duel','试斗','先与蟹壳青相斗，又遇上了一只鸡。',2,'一鸡瞥来',{related:['black','youth','cheng']}],
    ['concept','sketch','巫图','纸上画着佛寺、山石、青麻头和一只蛤蟆。',0,'非字而画'],
    ['concept','insect','青项金翅','用水从石穴里灌出，养在家中盆里。',0,'巨身修尾'],
    ['concept','black','小促织','短小，黑赤色。和先前捉来的那一只不同。',1,'短小，黑赤色',{related:['corner']}],
  ],
  facts:[
    {id:'guide',subject:'wife',cite:'非字而画',object:'sketch',at:'paper',text:'成妻代求，得到一幅画。',knownBy:['wife','cheng']},
    {id:'news',subject:'boy',cite:'啼告母',object:'wife',at:'wall',text:'孩子弄伤了促织，哭着告诉母亲。',knownBy:['boy','wife']},
    {id:'account',subject:'boy',cite:'身化促织',object:'black',at:'fight',text:'成子自述曾化为善斗的促织。',knownBy:['boy']},
  ],
})

// These are paired passages, not continuations in an imitation of the author's voice.
// Both sources must have been read, including when chapters were read out of order.
function parallel(book, title, left, right) {
  const { id:world, author, version, credit, policy } = book
  const pair = [left,right].map(id => book.objects.find(o => o.id === id).citation)
  const [{chapter:at}, {chapter,paragraph}] = pair
  const id = world + '-margin'
  const lines = pair.map(p => p.quote)
  const body = lines.join('\n')
  return {
    id, version:id+'-1', world, worldTitle:book.title, kind:'analysis', title, at,
    parent:{id:world,version,chapter,paragraph}, sample:true, mode:'extra',
    chapters:[{id:'text',title,body}], words:body.length, complete:true, policy,
    characters:[], tags:[], cover:'', images:[], author:'原文对读', authorId:'sample-concordance',
    ai:'assisted', credit: '原文 · '+author+'。'+credit+'选句与题目由 AI 辅助整理。',
    date:book.date, excerpt:lines[0],
  }
}

export const classics = [
  snow, feast, spring, cricket,
  parallel(snow,'庙门为什么推不开？','stone','fire'),
  parallel(feast,'刘备怕的是哪一声？','thunder','explain'),
  parallel(cricket,'纸上的石头，寺后的石头','sketch','find'),
]
