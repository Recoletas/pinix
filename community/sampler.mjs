import { pictureAnchor } from '@pinax/core/contracts/communityPictures'
import { sampleArt } from './sampleArt.mjs'
import { classics } from './classics/collection.mjs'
import { serials } from './serials.mjs'
import { fanSamples } from './fanSamples.mjs'
import { bindings } from './discovery.mjs'
import { issueIndex, responses, sceneAt } from './readingIssue.mjs'
import { sample, samplePolicy, citation } from './sample.mjs'
import { createSampler } from './sampleProjection.mjs'
import { splitParagraphs } from './content.mjs'
// The public pictures have the same placements offline and in the seeded community.
const illustrated = [...serials, ...classics]
export const samplePlates = {
  ...Object.fromEntries(illustrated.filter(w => w.images?.length).map(w => [w.version, w.images])),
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
  objects: s.objects?.map(({ cite, ...o }) => {
    if (cite) o.citation = citation(s.chapters.find((c) => c.id === o.at), cite)
    return o
  }),
  facts: s.facts?.map(({ cite, ...f }) => {
    if (cite) f.paragraph = citation(s.chapters.find((c) => c.id === f.at), cite).paragraph
    return f
  }),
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
export const fixtureEditions = [
  ...illustrated,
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

// Only these examples ship with the reader. The isolated scenario suite also
// needs unpublished fixtures for plot links, visibility and revision tests.
const examples = new Set(['winter', 'dawn', 'riddle'])
export const editions = fixtureEditions.filter(w => w.ai === 'human' || examples.has(w.id))
export const { sampler, sampleArchive } = createSampler(editions)
