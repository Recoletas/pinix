import { fandomList } from '../../../community/fandoms.mjs'
import { publicConnections, publicationTags } from '../../../shared/publicConnections'
import { alignPictures, placePicture } from '@pinax/core/contracts/communityPictures'
import { hasPlate, publicPolicy, splitParagraphs } from '@pinax/core/contracts/communityPublication'

export function reviewSubmission(draft, { stalePicture, uploading, missingOrigin, issue, actor, story }) {
  const title =
    draft.kind === 'discussion' && !draft.title.trim()
      ? Array.from(draft.chapters[0].body.trim().match(/^[^。！？!?\n]+[。！？!?]?/u)?.[0] || '')
          .slice(0, 36)
          .join('')
      : ''
  if (stalePicture) return { panel: 'media', message: '请重新选择插图所在的段落。' }
  if (['illustration', 'comic'].includes(draft.kind) && !draft.images.length)
    return { panel: 'media', message: '请先添加作品图片。' }
  if (uploading) return { panel: 'media', message: '配图还在上传，请稍后发布。' }
  if (issue || missingOrigin) return { panel: 'reference', message: issue || '请先核对创作来源。' }
  if (!(title || draft.title.trim()) || draft.chapters.some((c) => !c.body.trim() && !hasPlate(draft, c)))
    return { message: '请填写作品标题和正文。' }
  if (story && draft.mode === 'viewpoint' && !actor) return { panel: 'reference', message: '请选择视角人物' }
  if (story && draft.mode === 'alternative' && !draft.diff.some((line) => line.trim()))
    return { panel: 'reference', message: '请写下改变的前提' }
  return { title, panel: 'publish' }
}

export const blankChapter = () => ({ id: crypto.randomUUID(), title: '', body: '' })
export function newSubmission(seed, card) {
  const book = card(seed.world)
  const kind = seed.kind || (book ? 'side_story' : 'world')
  return {
    title: '',
    kind,
    mode: seed.mode || 'free',
    world: book?.id || '',
    ai: 'human',
    ...(seed.prompt ? { writingPrompt: seed.prompt } : {}),
    fandoms: fandomList([...(card(seed.from?.id)?.fandoms || book?.fandoms || []), ...(seed.fandoms || [])]),
    tags: [],
    characters: seed.characters || [],
    related: seed.related || [],
    at: seed.at || (seed.from?.id === book?.id ? seed.from?.chapter || '' : ''),
    style: seed.style || '',
    excerpt: '',
    credit: '',
    complete: true,
    alternatives: [],
    diff: seed.premise ? [seed.premise] : [],
    from:
      seed.from || (book ? { id: book.id, version: book.version, chapter: '', paragraph: null } : undefined),
    chapters: [blankChapter()],
    objects: [],
    facts: [],
    images: [],
    cover: '',
    map: '',
    mapAt: '',
    recommend: seed.recommend || '',
    policy: { ...publicPolicy },
  }
}

export function preparePictures(content) {
  for (const pic of content.images) {
    pic.placement ||= crypto.randomUUID()
    pic.links ||= []
    if (pic.after != null && !pic.anchor) {
      const section = content.chapters.find((c) => c.id === pic.chapter)
      const lines = splitParagraphs(section?.body || '')
      if (lines[pic.after]) placePicture(pic, lines, pic.after)
    }
  }
}

export function publication(content, original, worlds) {
  const payload = JSON.parse(JSON.stringify(content))
  delete payload.alternatives
  delete payload.writingPrompt
  Object.assign(payload, publicationTags(payload.tags, payload.tagAt, payload.chapters))
  if (payload.connections) {
    const archive = original ? payload.objects : worlds[payload.world]?.objects || []
    const selected = publicConnections(payload.connections, payload.chapters, archive, payload.fandoms)
    delete payload.connections
    Object.assign(payload, selected)
  }
  payload.images = alignPictures(
    payload.images,
    new Map(payload.chapters.map((c) => [c.id, splitParagraphs(c.body)])),
  )
  payload.diff = payload.diff.map((t) => t.trim()).filter(Boolean)
  if (original || !payload.diff.length || ['recommendation', 'discussion', 'world'].includes(payload.kind))
    payload.allowAdoption = false
  for (const part of payload.chapters) part.title = part.title.trim() || payload.title
  return payload
}
