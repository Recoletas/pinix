import { getDefaultComicPanelFrame } from './comicLayout'
import { createComicPage, listComicPagesInOrder, saveComicPage, saveComicPageDraft, saveComicPages } from './comicPageStore'

function scopedPages(projectId) {
  if (!projectId) throw new Error('请先选择作品')
  return listComicPagesInOrder().filter(page => page.projectId === projectId)
}

function requirePage(projectId, pageId) {
  const pages = scopedPages(projectId)
  const page = pages.find(item => item.id === pageId)
  if (!page) throw new Error('页面已不存在，请重新打开目录')
  return { page, pages }
}

export function renameComicPage(projectId, pageId, title) {
  const { page } = requirePage(projectId, pageId)
  const name = String(title || '').trim()
  if (!name) throw new Error('请输入页面名称')
  return saveComicPageDraft({ ...page, title: name })
}

export function duplicateComicPage(projectId, pageId) {
  const { page, pages } = requirePage(projectId, pageId)
  const copy = createComicPage({
    ...page, id: '', title: `${page.title || '漫画页'}（副本）`, status: 'draft', revision: 1,
    createdAt: Date.now(), updatedAt: Date.now(),
    panels: page.panels.map(panel => ({
      ...panel, id: '', pendingGeneration: null, generationError: '',
      generationStatus: panel.imageTakeIds.length ? 'ready' : 'idle',
      letteringObjects: panel.letteringObjects.map(object => ({ ...object, id: '' })),
      production: Object.fromEntries(Object.entries(panel.production).map(([stage, entry]) => [stage, {
        ...entry, pendingRequest: null, error: null,
        status: entry.status === 'working' ? (entry.selectedArtifactId ? 'review' : 'empty') : entry.status
      }]))
    }))
  })
  if (!page.sequenceId) return saveComicPages([copy]).find(item => item.id === copy.id)
  const sequence = pages.filter(item => item.sequenceId === page.sequenceId)
  sequence.splice(sequence.findIndex(item => item.id === pageId) + 1, 0, copy)
  const saved = saveComicPages(sequence.map((item, index) => ({ ...item, pageNumber: index + 1 })))
  return saved.find(item => item.id === copy.id)
}

export function moveComicSequencePage(projectId, pageId, delta) {
  const { page, pages } = requirePage(projectId, pageId)
  if (!page.sequenceId) throw new Error('单页需先组成序列，才能调整阅读顺序')
  const sequence = pages.filter(item => item.sequenceId === page.sequenceId)
  const index = sequence.findIndex(item => item.id === pageId)
  const target = index + delta
  if (![-1, 1].includes(delta) || target < 0 || target >= sequence.length) return page
  ;[sequence[index], sequence[target]] = [sequence[target], sequence[index]]
  saveComicPages(sequence.map((item, order) => ({ ...item, pageNumber: order + 1 })))
  return page
}

export function groupStandaloneComicPages(projectId, title) {
  const pages = scopedPages(projectId).filter(item => !item.sequenceId)
  if (pages.length < 2) throw new Error('至少需要两张单页')
  const sequenceId = `sequence_${createComicPage({}).id}`
  return saveComicPages(pages.map((page, index) => ({
    ...page, sequenceId, sequenceTitle: String(title || '').trim() || '漫画序列', pageNumber: index + 1
  })))
}

export function createBlankComicPage(projectId, count, source = null, script = null) {
  if (!projectId || ![1, 2, 4, 6].includes(count)) throw new Error('请先选择作品和格数')
  if (source && source.projectId !== projectId) throw new Error('请重新选择本书的素材')
  if (script && (!source || script.projectId !== projectId ||
    !script.sourceRefs?.some(ref => ref.refType === 'narrative-asset' && ref.refId === source.id && ref.projectId === projectId) ||
    script.panels?.length !== count || script.panels.some(panel => !panel.visual?.trim()))) {
    throw new Error('请核对本书素材和选中的镜头。')
  }
  const refs = source ? [{
    refType: 'narrative-asset', refId: source.id, projectId, excerpt: String(source.content || '').slice(0, 240)
  }] : []
  const layout = count === 6 ? 'page-6' : 'strip-4'
  const panels = Array.from({ length: count }, (_, index) => {
    const order = index + 1
    const frame = getDefaultComicPanelFrame(layout, order, count)
    if (count === 2) {
      // Use the top and bottom row boundaries of the existing four-panel preset.
      const left = getDefaultComicPanelFrame(layout, 1 + index * 2, 4)
      const right = getDefaultComicPanelFrame(layout, 2 + index * 2, 4)
      frame.points = [left.points[0], right.points[1], right.points[2], left.points[3]]
    }
    const shot = script?.panels[index]
    return {
      order, frame, visual: shot?.visual.trim() || '', continuityRefs: refs,
      dialogue: shot?.dialogue, caption: shot?.caption, direction: shot?.direction
    }
  })
  return saveComicPage(createComicPage({
    projectId, title: script?.title || '新漫画页', layout, sourceRefs: refs, panels,
    styleBible: script?.styleBible, visualBible: script?.visualBible,
    continuityNotes: script?.continuityNotes, pagePurpose: script?.pagePurpose, pageTurnHook: script?.pageTurnHook
  }))
}
