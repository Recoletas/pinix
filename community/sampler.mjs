import { visiblePictures, pictureAnchor } from '@pinax/core/contracts/communityPictures'
import { sampleArt } from './sampleArt.mjs'
import { fanSamples } from './fanSamples.mjs'
import { bindings, plotKind } from './discovery.mjs'
import { issueIndex, responses, sceneAt } from './readingIssue.mjs'
import { sample, samplePolicy } from './sample.mjs'
import { summary, discoveryFields, readerArchive, splitParagraphs, readKey } from './content.mjs'
// The public pictures have the same placements offline and in the seeded community.
export const samplePlates = {
  'green-marble-1': [
    { id: sampleArt.marble, placement: 'marble', width: 1536, height: 1024, caption: '女贞路四号' },
  ],
  'winter-1': [
    {
      id: sampleArt.market,
      placement: 'north-bridge',
      chapter: 'bells',
      after: 5,
      width: 1536,
      height: 1024,
      caption: '早市，钟响之前',
      links: ['market', 'bridge'],
      reference: true,
      anchor: pictureAnchor(splitParagraphs(sample[0].chapters[0].body), 5),
    },
  ],
  'dawn-1': [{ id: sampleArt.cover, placement: 'winter-dawn', width: 1774, height: 887 }],
  'three-coins-1': [
    {
      id: sampleArt.mending,
      placement: 'counter',
      width: 1536,
      height: 1024,
      caption: '霍格莫德，十月末',
      reference: true,
      links: ['shop'],
    },
  ],
  'horse-rain-1': [
    {
      id: sampleArt.horse,
      placement: 'doorstep',
      width: 1536,
      height: 1024,
      caption: '第三天清早',
      reference: true,
    },
  ],
}
const originals = sample.map((s, i) => ({
  ...s,
  id: s.id,
  version: s.id + '-1',
  world: sample[0].id,
  worldTitle: sample[0].title,
  authorId: 'sample-' + sample.findIndex((other) => other.author === s.author),
  sample: true,
  cover: s.cover || '',
  images: samplePlates[s.id + '-1'] || [],
  words: s.chapters.reduce((sum, ch) => sum + ch.body.length, 0),
  characters: s.characters || [],
  complete: true,
  policy: samplePolicy,
  ai: 'generated',
  mode: s.fork ? 'extra' : 'free',
  date: new Date(Date.UTC(2026, 11, 1, [2, 4, 5, 6, 3, 1][i])).toISOString(),
  parent: i
    ? {
        id: sample[0].id,
        version: sample[0].id + '-1',
        chapter: s.fork || '',
        paragraph: s.paragraph ?? null,
      }
    : null,
}))
const shorts = fanSamples.map(({ body, ...s }, i) => ({
  ...s,
  version: s.id + '-1',
  world: s.id,
  worldTitle: s.title,
  kind: 'world',
  chapters: [{ id: 'text', title: s.title, body }],
  author: 'Pinix 选集',
  authorId: 'sample-anthology',
  sample: true,
  cover: '',
  images: [],
  characters: (s.objects || []).filter((o) => o.kind === 'person').map((o) => o.id),
  objects: s.objects || [],
  facts: [],
  words: body.length,
  complete: true,
  policy: { ...samplePolicy, tavern: false },
  ai: 'generated',
  mode: 'free',
  parent: null,
  // Interleave the offline collection with the existing original and its spin-offs.
  date: new Date(Date.UTC(2026, 11, 1, 5, 45 - i * 40)).toISOString(),
}))
function illustration(id, source, title, body, tags, date) {
  const story = shorts.find((w) => w.id === source)
  const version = id + '-1'
  const images = samplePlates[version]
  return {
    id,
    version,
    title,
    kind: 'illustration',
    world: story.id,
    worldTitle: story.title,
    parent: { id: story.id, version: story.version, chapter: '', paragraph: null },
    author: story.author,
    authorId: story.authorId,
    fandoms: story.fandoms,
    policy: story.policy,
    chapters: [{ id: 'art', title, body }],
    tags,
    characters: [],
    images,
    cover: images[0].id,
    ai: 'generated',
    sample: true,
    mode: 'free',
    complete: true,
    words: body.length,
    date,
    excerpt: body.split('\n')[0],
  }
}
export const editions = [
  ...originals,
  ...shorts,
  ...responses(shorts, samplePlates),
  illustration(
    'three-coins',
    'hogsmeade-mending',
    '三个纳特',
    '打烊时，我把台灯往窗边挪了挪。\n从邮局那头拐过来，隔着半条街就能看见这点橘红。',
    ['霍格莫德', '织补店', '多比'],
    '2026-12-01T03:35:00.000Z',
  ),
  illustration(
    'horse-rain',
    'horse-at-dawn',
    '檐下有匹马',
    '我还当是有人在敲门。\n一拉开门闩，才看清是那只木桶，随着白马点头，一下，一下，碰在门板上。',
    ['白龙马', '取经路上', '雨'],
    '2026-12-01T02:15:00.000Z',
  ),
].map((item) => ({
  ...item,
  entities: bindings(issueIndex[item.id] || {}, item.world),
  ...(item.id === 'three-coins'
    ? {
        scene: sceneAt(
          shorts.find((s) => s.id === item.world),
          '多比付了三个纳特',
        ),
      }
    : {}),
}))

export function sampler(progress, id, chapter) {
  const seen = (work, at) => Boolean(progress[readKey(work, at)])
  const byId = new Map(editions.map((w) => [w.id, w]))
  const allowed = editions.filter(
    (row) => !row.parent?.chapter || seen(byId.get(row.parent.id), row.parent.chapter),
  )
  const roots = new Map(allowed.filter((w) => w.id === w.world).map((w) => [w.id, w]))
  const worlds = Object.fromEntries([...roots].map(([key, row]) => [key, readerArchive(row, seen)]))
  const card = (row) => {
    const root = roots.get(row.world)
    const fields = discoveryFields(
      row,
      root,
      worlds[row.world].objects,
      (at) => seen(root, at),
      (at) => seen(row, at),
    )
    const item = summary(row, fields, seen)
    const point = row.scene || row.parent
    if (point?.chapter && plotKind(row) && seen(byId.get(row.parent.id), point.chapter)) {
      const { chapter, paragraph } = point
      item.plot = { kind: plotKind(row), chapter, paragraph, currentParagraph: paragraph }
      item.quotation = splitParagraphs(byId.get(row.parent.id).chapters.find((c) => c.id === chapter).body)[
        paragraph
      ]
      item.parent.currentVersion = row.parent.version
    }
    return item
  }
  const feed = allowed.map(card).sort((a, b) => b.date.localeCompare(a.date))
  if (!id)
    return {
      feed,
      progress,
      follows: [],
      reactions: [],
      blocks: [],
      lists: [],
      messages: [],
      preferences: {},
      worlds,
      self: null,
      offline: true,
    }
  const item = allowed.find((w) => w.id === id)
  const part = item?.chapters.find((ch) => ch.id === chapter) || item?.chapters[0]
  if (!part) throw Error('请先阅读对应的原作章节。')
  const archive = worlds[item.world]
  const root = roots.get(item.world)
  const media = visiblePictures(item, part.id, seen, archive.objects).map(({ id, ...picture }) => ({
    ...picture,
    url: id,
  }))
  const ids = new Set([...item.characters, ...media.flatMap((p) => p.links)])
  const references = {
    ...archive,
    id: root.id,
    title: root.title,
    version: root.version,
    objects: archive.objects.filter((o) => ids.has(o.id)),
    facts: archive.facts.map((f) => ({ ...f, name: archive.objects.find((o) => o.id === f.subject)?.name })),
  }
  return {
    ...card(item),
    references,
    chapter: part.id,
    chapterTitle: part.title,
    paragraphs: splitParagraphs(part.body),
    comments: [],
    parent: item.parent,
    diff: item.diff || [],
    versions: [{ version: item.version, date: item.date }],
    media,
  }
}
