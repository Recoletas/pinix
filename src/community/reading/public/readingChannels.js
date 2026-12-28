import { arrangeIssue } from '../../../../community/readingPicks.mjs'
export { selection, classicalSelection, editorialOrder, inCatalogue, issueWorks, fullStory, storyWorld } from '../../../../community/readingPicks.mjs'
import { isCentral } from '../../../../community/discovery.mjs'
import { readKey } from '../../../../community/content.mjs'
import { data, following, readLink, temporary } from '../../shell/runtime/scope'
import { fromProgress, latestPosition } from '../../shell/runtime/positions'

export const channels = { '/': ['推荐', '关注'] }
export const searchTabs = ['作品', '世界', '同人圈', '人物', '关系', '主题']
export const libraryTabs = ['全部', '原创', '同人', '完结', '古典选读', '图画', '命题']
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

export function chapterLabel(work, chapter, index) {
  if (work.source?.start) {
    if (chapter.title) return chapter.title
    const first = work.chapters.findIndex(c => c.id === work.source.start)
    if (index < first) return index === first - 1 ? '序章' : '前言'
    const number = index - first + 1
    return number > work.source.mainCount ? '附录 ' + (number - work.source.mainCount) : '第 ' + number + ' 章'
  }
  return (index + 1) + '\u2003' + (chapter.title || '未读章节')
}

// A partial chapter stays open at the saved position. Only advance to a later unread chapter.
export function startReading(work) {
  const recent = !temporary.value && lastRead(work)
  const chapters = work.chapters
  const current = recent ? fromProgress(work) : work.source?.start || chapters[0]?.id
  const index = chapters.findIndex((c) => c.id === current)
  const next = recent && chapters[index]?.read && chapters.find((c, i) => i > index && !c.read)
  let action = chapters.length > 1 ? '读第一章' : '读全文'
  if (work.source && !work.source.fullText && work.kind === 'world') action = '读' + work.source.label
  if (work.kind === 'illustration') action = '看插画'
  if (work.kind === 'comic') action = '读漫画'
  return {
    link: readLink(work, next ? next.id : current),
    action: next ? '读下一章' : recent ? '继续读' : action,
  }
}

export function recommendations(feed) {
  return arrangeIssue(feed, temporary.value)
}
