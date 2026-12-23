import { sampleArt } from '../../community/sampleArt.mjs'
import { isCentral } from '../../community/discovery.mjs'
import { readKey } from '../../community/content.mjs'
import { data, following, fromProgress, latestPosition, readLink, temporary } from './state'

export const channels = { '/': ['推荐', '关注'], '/worlds': ['此刻', '世界', '书库'] }
export const worldTabs = ['作品', '同人圈', '人物', '关系', '主题']
export const libraryTabs = ['全部', '原创', '同人', '完结', '图画', '命题']

export function channelOf(route) {
  const { tab } = route.query
  if (route.path === '/') return tab === '关注' ? '关注' : '推荐'
  if (worldTabs.includes(tab) || tab === '世界' || tab === '作品世界') return '世界'
  if (libraryTabs.includes(tab) || tab === '书库') return '书库'
  return '此刻'
}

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
    id: 'hogsmeade-mending',
    image: sampleArt.window,
    category: '短篇',
    quote: '“多比付了三个纳特，”他说，\n“是请您把洞往旁边挪一挪。”',
  },
  {
    id: 'winter',
    image: sampleArt.cover,
    category: '节选两章',
    quote:
      '十二月的最后一天，\n有人送来一只不走的钟。\n母亲让我把它送回去。她说，\n城里还没有穷到要卖时间的地步。',
  },
  { id: 'beika-owl', category: '推理' },
  { id: 'owl-post', image: sampleArt.marble, category: '书信' },
]

export const selection = (work) =>
  work.sample && work.version === work.id + '-1' && selections.find((s) => s.id === work.id)

export function recommendations(feed) {
  if (temporary.value) return feed
  const seen = new Set()
  const primary = []
  const other = []
  const priority = (w) => {
    const pick = selection(w)
    return pick ? selections.length - selections.indexOf(pick) : 0
  }
  // Preserve the service's ranking. Use editorial choices only to break ties.
  const rows = [...feed].sort((a, b) => (b.score || 0) - (a.score || 0) || priority(b) - priority(a))
  for (const work of rows) {
    if (seen.has(work.world) || work.chapters.every((c) => c.read)) other.push(work)
    else {
      primary.push(work)
      seen.add(work.world)
    }
  }
  return primary.concat(other)
}
