import { sampleArt } from '../../community/sampleArt.mjs'
import { isCentral } from '../../community/discovery.mjs'
import { readKey } from '../../community/content.mjs'
import { data, following, fromProgress, latestPosition, readLink, temporary } from './state'

export const channels = { '/': ['推荐', '关注'] }
export const searchTabs = ['作品', '世界', '同人圈', '人物', '关系', '主题']
export const libraryTabs = ['全部', '原创', '同人', '完结', '图画', '命题']
export const searchTab = (tab) => (searchTabs.includes(tab) ? tab : '作品')
export const channelOf = (route) => (route.query.tab === '关注' ? '关注' : '推荐')

export function follows(row) {
  return (
    following('world', row.world) ||
    row.fandoms?.some((name) => following('fandom', name)) ||
    following('author', row.authorId) ||
    row.entities?.some((e) => isCentral(e) && following('entity', e.id)) ||
    row.tags.some((t) => following('tag', t)) ||
    row.characters.some((id) => following('character', row.world + ':' + id)) ||
    data.value.lists.some((l) => following('list', l.id) && l.works.includes(row.id))
  )
}
export function lastRead(row) {
  const pos = latestPosition(row)
  return Math.max(
    0,
    pos?.time || 0,
    ...row.chapters.map((ch) => Number(data.value.progress[readKey(row, ch.id)]) || 0),
  )
}

// A partial chapter stays open at the saved position. Only advance to a later unread chapter.
export function startReading(work) {
  const recent = !temporary.value && lastRead(work)
  const chapters = work.chapters
  const current = recent ? fromProgress(work) : chapters[0]?.id
  const index = chapters.findIndex((c) => c.id === current)
  const next = recent && chapters[index]?.read && chapters.find((c, i) => i > index && !c.read)
  let action = chapters.length > 1 ? '读第一章' : '读全文'
  if (work.kind === 'illustration') action = '看插画'
  if (work.kind === 'comic') action = '读漫画'
  return {
    link: readLink(work, next ? next.id : current),
    action: next ? '读下一章' : recent ? '继续读' : action,
  }
}

const selections = [
  {
    id: 'winter',
    image: sampleArt.cover,
    category: '工业奇幻',
    quote: '十二月的最后一天，有人送来一只不走的钟。',
  },
  {
    id: 'hogsmeade-mending',
    image: sampleArt.window,
    category: '短篇',
    quote: '“多比付了三个纳特，”他说，\n“是请您把洞往旁边挪一挪。”',
  },
  { id: 'horse-at-dawn', image: sampleArt.horse, category: '短篇' },
  { id: 'owl-post', image: sampleArt.marble, category: '书信' },
  { id: 'beika-owl', category: '推理' },
]

export const selection = (work) =>
  work.sample && work.version === work.id + '-1' && selections.find((s) => s.id === work.id)

export function editorialOrder(work) {
  const pick = selection(work)
  return pick ? selections.length + 1 - selections.indexOf(pick) : Number(!!work.cover)
}

// Use public covers only. A chapter illustration belongs to its projected archive.
export function illustratedWorks(feed) {
  return recommendations(feed.filter((w) => w.id === w.world && (w.cover || selection(w)?.image)))
}

export function recommendations(feed) {
  if (temporary.value) return feed
  const seen = new Set()
  const primary = []
  const other = []
  // Preserve the service's ranking. Use editorial choices only to break ties.
  const rows = feed
    .filter((w) => !w.less)
    .sort((a, b) => (b.score || 0) - (a.score || 0) || editorialOrder(b) - editorialOrder(a))
  for (const work of rows) {
    if (seen.has(work.world) || work.chapters.every((c) => c.read)) other.push(work)
    else {
      primary.push(work)
      seen.add(work.world)
    }
  }
  // Reserve one of the four first places for another world outside the learned matches.
  if (primary.length > 4 && primary.slice(0, 4).every((w) => w.score > 0)) {
    const fresh = primary.findIndex((w) => !w.score)
    if (fresh > 3) primary.splice(3, 0, ...primary.splice(fresh, 1))
  }
  return primary.concat(other)
}
