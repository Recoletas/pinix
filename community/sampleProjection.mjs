import { visiblePictures } from '@pinax/core/contracts/communityPictures'
import { plotKind } from './discovery.mjs'
import { readingReferences } from './readingReferences.mjs'
import {
  chapterWindow,
  summary,
  discoveryFields,
  readerArchive,
  splitParagraphs,
  readKey,
} from './content.mjs'

// The same projection serves the server fixtures and the device's offline editions.
export function createSampler(editions) {
  return { sampleArchive, sampler }

  function sampleArchive(progress, id, version, chapter) {
    const root = editions.find((w) => w.id === id && w.world === id && w.version === version)
    const seen = (work, at) => Boolean(progress[readKey(work, at)])
    if (!root || (chapter && !seen(root, chapter))) throw Error('请先阅读对应的原作章节。')
    const restricted = { ...progress }
    const window = chapterWindow(root, seen, [chapter])
    for (const ch of root.chapters) if (!window.seen(root, ch.id)) delete restricted[readKey(root, ch.id)]
    const { feed, worlds } = sampler(restricted)
    return {
      ...worlds[id],
      book: feed.find((w) => w.id === id),
      works: feed.filter((w) => w.world === id && w.id !== id),
    }
  }

  function sampler(progress, id, chapter) {
    const seen = (work, at) => Boolean(progress[readKey(work, at)])
    const byId = new Map(editions.map((w) => [w.id, w]))
    const allowed = editions.filter(
      (row) =>
        [row.parent?.chapter, row.scene?.chapter].every((at) => !at || seen(byId.get(row.parent.id), at)) &&
        [row.at, ...(row.gates || [])].every((at) => !at || seen(byId.get(row.world), at)),
    )
    const roots = new Map(allowed.filter((w) => w.id === w.world).map((w) => [w.id, w]))
    const worlds = Object.fromEntries([...roots].map(([key, row]) => [key, readerArchive(row, seen)]))
    const card = (row, scope, here, objects) => {
      const root = roots.get(row.world)
      const fields = discoveryFields(
        row,
        root,
        objects || worlds[row.world].objects,
        (at) => (scope || seen)(root, at),
        (at) => (here || seen)(row, at),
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
    const feed = allowed.map((row) => card(row)).sort((a, b) => b.date.localeCompare(a.date))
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
    const root = roots.get(item.world)
    const scope = chapterWindow(root, seen, [item === root ? part.id : item.parent?.chapter, item.at])
    const archive = readerArchive(root, scope.seen)
    const here = chapterWindow(item, seen, [part.id]).seen
    const media = visiblePictures(item, part.id, here, archive.objects).map(({ id, ...picture }) => ({
      ...picture,
      url: id,
    }))
    const paragraphs = splitParagraphs(part.body)
    const references = readingReferences({
      root,
      row: item,
      chapter: part.id,
      archive,
      chapters: scope.chapters,
      media,
      paragraphs,
      passages: new Map(scope.chapters.map((ch) => [ch.id, splitParagraphs(ch.body)])),
    })
    return {
      ...card(item, scope.seen, here, archive.objects),
      references,
      chapter: part.id,
      chapterTitle: part.title,
      paragraphs,
      comments: [],
      credit: item.credit,
      parent: item.parent,
      diff: item.diff || [],
      versions: [{ version: item.version, date: item.date }],
      media,
    }
  }
}
