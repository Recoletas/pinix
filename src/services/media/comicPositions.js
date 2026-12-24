import { getItem, setItem, STORAGE_KEYS } from '../../composables/useStorage'

const sections = ['panels', 'production', 'lettering', 'page']

// Navigation hints only. Never store manuscript content or replace a page
// selected explicitly from another book, a link or an outstanding request.
function positions() {
  const value = getItem(STORAGE_KEYS.COMIC_POSITIONS)
  return Array.isArray(value) ? value.filter(item => item?.projectId && item.pageId && item.panelId) : []
}

export function readComicPosition(projectId, pages, pageId = '', hints = positions()) {
  if (!projectId) return null
  for (const saved of hints) {
    if (saved.projectId !== projectId || (pageId && saved.pageId !== pageId)) continue
    const page = pages.find(p => p.projectId === projectId && p.id === saved.pageId)
    if (!page) continue
    if (!page.panels.some(p => p.id === saved.panelId)) return { pageId: page.id, pane: 'page', section: 'panels' }
    return {
      pageId: page.id, panelId: saved.panelId,
      pane: saved.pane === 'panel' ? 'panel' : 'page',
      section: sections.includes(saved.section) ? saved.section : 'panels'
    }
  }
  return null
}

export function saveComicPosition(page, panelId, pane, section) {
  if (!page?.projectId || !page.panels.some(p => p.id === panelId) || !sections.includes(section)) return
  const entry = { projectId: page.projectId, pageId: page.id, panelId, pane: pane === 'panel' ? 'panel' : 'page', section }
  const items = positions()
  if (Object.keys(entry).every(key => items[0]?.[key] === entry[key])) return
  const others = items.filter(item => item.projectId !== entry.projectId || item.pageId !== entry.pageId)
  setItem(STORAGE_KEYS.COMIC_POSITIONS, [entry, ...others.slice(0, 39)])
}
