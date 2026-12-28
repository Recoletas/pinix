// Only the demo entry creates this copy. Both chapters use the original
// bundled sample, never an imported book or the author's private project.
import { library, blankNote } from '../src/services/writing/privateLibrary'
import { openArchive, openWorld, saveCard } from '../src/services/writing/manuscriptWorld'
import { draftPage, markLink, passageLink, attachImage, writePage } from '../src/services/writing/comicDrafts'
import { layoutOf, atParagraph } from '../src/services/writing/chapterPictures'
import { preparePhoto } from '../src/services/writing/privatePictures'
import { recordLine } from '../src/services/writing/worldEvidence'
import { edition } from './reading'
import { phrases } from './recording'

// Older rehearsals may contain edits. Leave them alone.
const key = 'pinix.tour.exercise.v2'
const notes = [
  '早市的声音\n一铲栗子落回铁锅。钟一响，铲子就停了。',
  '邮票\n让温斯顿多压一遍右下角。孩子再问一次，他再压一遍。',
  '退信\n邮差去对了街，敲对了门。早到了四十年。',
]

async function pictures() {
  return Promise.all(
    ['winter-market', 'winter-bells'].map(async (name) => {
      const result = await fetch('./' + name + '.webp')
      if (!result.ok) throw Error('配图没有打开，请重新启动演示。')
      const blob = await result.blob()
      return { blob, photo: await preparePhoto(blob) }
    }),
  )
}

function span(text, phrase) {
  const start = text.indexOf(phrase)
  if (start < 0) throw Error('样章已经更新，请核对练习稿里的原句。')
  return { start, end: start + phrase.length }
}

async function prepare() {
  const prior = localStorage.getItem(key)
  if (prior) {
    const keys = JSON.parse(prior)
    const chapters = (await library.list()).filter((h) => h.kind === 'chapter')
    const saved = keys.map((id) => chapters.some((h) => h.key === id))
    if (saved.every(Boolean)) return keys
    if (saved.some(Boolean)) throw Error('练习稿缺少一章。请在写作页检查《查无此人》，其余修改已保留。')
  }

  const [sample, art] = await Promise.all([edition('winter'), pictures()])
  const [opening, letter] = sample.chapters
  const content = opening.body
  const bell = span(content, phrases.bell)
  const at = span(letter.body, phrases.desk).end
  const originals = new Map(art.map(({ blob, photo }) => [photo.hash, blob]))
  const first = await library.createBook('查无此人', opening.title)
  const text = await library.save(first, {
    content,
    title: opening.title,
    cursor: { start: bell.end, end: bell.end },
  })
  const layout = layoutOf(text.value)
  const market = layout.lines.findIndex((line) => line.includes('从北桥望过去'))
  const corner = layout.lines.findIndex((line) => line.includes('刚拐过街角'))
  const photo = { ...art[0].photo, placements: [atParagraph(layout, market)] }
  const row = await library.save(text, {
    content,
    title: opening.title,
    cursor: text.cursor,
    photos: [photo, art[1].photo],
    originals,
  })
  const archive = await openArchive(row.bookId)
  await saveCard(archive, {
    name: '李维德',
    type: 'character',
    aliases: [],
    notes: '他只当自己是来送钟的。信封上的名字已经洇开了，先别让他认出自己的名字。',
    questions: '卖栗子的老人怎么知道他要去钟表街十七号？',
  })
  const world = await openWorld(row, bell)
  await recordLine(world, world.entries.find((entry) => entry.name === '李维德'), {
    authority: 'fact',
    text: '李维德在市场拐角听见怀里的钟响了三声。',
  })
  for (const note of notes)
    await library.save(blankNote(), { content: note, title: '', cursor: { start: 0, end: 0 } })

  const page = draftPage(row.bookId, {
    title: '拐过街角',
    shots: [
      { visual: '北桥望向早市，玻璃顶棚下亮着煤气灯。', caption: '十二月的最后一天。' },
      { visual: '李维德抱紧大衣里的钟，转过街角。', caption: '当。' },
    ],
  })
  const cuts = [market, corner]
  page.value.panels.forEach((panel, i) => {
    markLink(page.value, panel.id, passageLink(row, layout.ranges[cuts[i]]))
    attachImage(page, panel.id, art[i].photo)
  })
  await writePage(page, null, originals)
  const second = await library.append(row.bookId, letter.title)
  const draft = await library.save(second, {
    title: letter.title,
    content: letter.body,
    cursor: { start: at, end: at },
  })
  const keys = [row.key, draft.key]
  localStorage.setItem(key, JSON.stringify(keys))
  return keys
}

export async function exercise(opening) {
  const chapters = await (navigator.locks ? navigator.locks.request(key, prepare) : prepare())
  return library.read(chapters[opening ? 0 : 1])
}
