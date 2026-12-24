import { getResolvedApiSettings } from '../api'
import { runGenerationTask } from '../generationService'
import { createComicPage, normalizeComicPanelDirection } from './comicPageStore'
import { createComicScriptService } from '@pinax/core/media/comicScriptService'

const ports = { getResolvedApiSettings, runGenerationTask, createComicPage, normalizeComicPanelDirection }
export const { buildComicScriptMessages, parseComicScript, generateComicPageScript } = createComicScriptService(ports)

// Core accepts four or six panels. Short layouts show all four suggestions
// and let the author choose shots before writing any page.
export async function suggestComicShots(source, count, signal) {
  if (!source?.projectId || !source.content?.trim()) throw new Error('请先选择有正文的本书素材。')
  const service = createComicScriptService({
    ...ports,
    runGenerationTask: options => runGenerationTask({
      ...options, signal, attempts: options.attempts.slice(0, 1)
    })
  })
  const { page } = await service.generateComicPageScript({
    sourceTitle: source.title, sourceText: source.content, projectId: source.projectId,
    sourceRefs: [{ refType: 'narrative-asset', refId: source.id, projectId: source.projectId }],
    panelCount: count === 6 ? 6 : 4
  })
  return page
}
