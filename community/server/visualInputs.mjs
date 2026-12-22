import { fingerprintDocument } from '../../src/services/agents/authoring/authoringTextTransaction.js'
import { z } from 'zod'
import { isCircleRoot } from '../fandoms.mjs'
import { pictureAnchor } from '@pinax/core/contracts/communityPictures'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { splitParagraphs, draftObjectsAt } from '../content.mjs'
import { catalog } from './catalog.mjs'
import { pool, one, check } from './database.mjs'
import { publishedImage } from './media.mjs'

const offset = z.int().nonnegative()
const key = z.string().min(1).max(128)
export const visualInput = z.strictObject({
  id: z.uuid(),
  draft: z.uuid(),
  revision: z.int().positive(),
  chapter: key,
  kind: z.enum(['write', 'draw', 'compare']),
  actor: key.optional(),
  includeFandoms: z.boolean().default(false),
  after: offset.nullable().optional(),
  hash: z.string().length(64),
  reference: z
    .union([
      z.strictObject({ id: z.uuid() }),
      z.strictObject({ placement: key }),
      z.strictObject({ candidate: z.uuid() }),
    ])
    .optional(),
  instruction: z.string().trim().max(500).default(''),
  selected: z.array(key).max(3).default([]),
  selection: z.strictObject({ start: offset, end: offset, mode: z.enum(['rewrite', 'continue']) }).optional(),
})

export async function attachment(owner, ref, view, origin, scope, draft) {
  if (!ref) return
  if (ref.candidate) {
    const candidate = await one(
      pool,
      `SELECT coalesce(j.data,i.data) AS data FROM visual_jobs j LEFT JOIN images i ON i.id=j.asset
      WHERE j.id=$1 AND j.owner=$2 AND j.draft=$3 AND j.kind='draw' AND j.state='ready'`,
      [ref.candidate, owner, draft],
    )
    check(candidate?.data, '请选择本草稿中的候选。', 403)
    return candidate.data
  }
  if (ref.id) {
    const owned = await one(pool, 'SELECT data FROM images WHERE id=$1 AND owner=$2', [ref.id, owner])
    check(owned, '仅可使用自己的图片或作者授权的参考图。', 403)
    return owned.data
  }
  check(origin, '参考图缺少来源。', 403)
  const pic = view
    .referencePictures(origin, scope.chapter, scope.at, scope.actor)
    .find((p) => p.placement === ref.placement)
  check(pic, '这张图没有参考授权或尚未解锁。', 403)
  const data = await publishedImage(pool, origin, pic.id)
  check(data, '参考图已不可用。', 409)
  return data
}
export function requirePictureWriting(messages) {
  messages[0].content +=
    ' 固定原文视点，只取一个原文视角能看见的画面细节。保留原句的人称、动作和确定事实。原段没有人物时，不能添入一个观察者。不要解释配图，不猜测画外人物、身份或因果。最多三句。'
  return messages
}
export async function visualMaterial(req, input, { context, trialMessages }) {
  const saved = await one(pool, 'SELECT content,revision FROM drafts WHERE id=$1 AND owner=$2', [
    input.draft,
    req.user.id,
  ])
  check(saved && saved.revision === input.revision, '草稿有新修改，请保存后重新选择原段。', 409)
  const draft = { objects: [], characters: [], related: [], ...saved.content }
  const chapter = draft.chapters.find((c) => c.id === input.chapter)
  check(chapter, '请选择当前草稿中的章节。', 422)
  const actor = draft.mode === 'viewpoint' ? draft.characters[0] : input.kind === 'write' ? input.actor : ''
  const scope = draft.from && { ...draft.from, actor, at: draft.at }
  const view = scope && (await catalog(pool, req))
  const origin = scope && view.get(scope.id, scope.version)
  const source = scope && (await context(req, scope, view))
  if (!scope) check(isCircleRoot(draft), '请指定分支来源。', 403)
  else {
    check(
      origin.world === draft.world && source.policy.ai && source.policy.fork,
      '来源未开放二创或 AI 辅助。',
      403,
    )
    if (draft.mode === 'viewpoint') check(actor, '请先选择视角人物。', 422)
  }
  const chosen = scope ? source.objects : draftObjectsAt(draft, chapter.id)
  const viewpoint = actor && chosen.find((o) => o.id === actor && o.kind === 'person')
  if (actor) check(viewpoint, '请重新选择已公开的视角人物。', 403)
  const lines = splitParagraphs(chapter.body)
  const after = input.after ?? null
  const writing = input.kind === 'write'
  const range = input.selection
  if (writing)
    check(
      range && range.end >= range.start && range.end <= chapter.body.length && input.reference,
      '请选择图片和试读段落。',
      422,
    )
  const text = writing
    ? chapter.body.slice(range.start, range.end)
    : after == null
      ? source?.quote || ''
      : lines[after]
  check(
    typeof text === 'string' &&
      text.length <= 3000 &&
      (text.trim() || writing || (input.kind === 'draw' && (input.instruction || input.selected.length))) &&
      sha256HexOfText(text) === input.hash,
    '选段已经变化，请重新确认原文。',
    409,
  )
  const bytes = await attachment(req.user.id, input.reference, view, origin, scope, input.draft)
  const details = {
    chapter: chapter.id,
    after,
    quote: Array.from(text).slice(0, 96).join(''),
    revision: input.revision,
    ...(!writing && after == null && { hash: input.hash }),
    ...(!writing && after != null && { anchor: pictureAnchor(lines, after) }),
  }
  if (writing) {
    const messages = trialMessages(
      {
        mode: range.mode,
        fandoms: input.includeFandoms ? draft.fandoms : undefined,
        text,
        instruction: input.instruction,
        before: chapter.body.slice(Math.max(0, range.start - 600), range.start),
        after: chapter.body.slice(range.end, range.end + 600),
        selected: [...draft.characters, ...draft.related].slice(0, 12),
        premise: draft.diff.join('\n').slice(0, 1000),
        style: draft.style,
        source: scope || { actor },
      },
      source || { objects: viewpoint ? [viewpoint] : [], facts: [] },
      req.user.preferences.creating,
    )
    details.selection = range
    details.original = text
    if (!text) details.anchor = fingerprintDocument(chapter.body)
    return { text, bytes, details, messages: requirePictureWriting(messages) }
  }
  if (input.kind === 'compare')
    check(bytes && input.selected.length <= 1, '请选择一张插图，最多补充一份档案。', 422)
  const entries = input.selected
    .map((id) => {
      const entry = chosen.find((o) => o.id === id)
      check(entry, '该档案在此处尚未公开。', 403)
      const anchor = entry.visual ? '【固定外观与场景特征】' + entry.visual.slice(0, 360) + '；' : ''
      return entry.name + '：' + anchor + entry.text.slice(0, 240)
    })
    .join('\n')
  const fandoms =
    input.includeFandoms && draft.fandoms?.length ? '同人作品　' + draft.fandoms.join(' × ') : ''
  const background = [fandoms, entries].filter(Boolean).join('\n')
  return { text, bytes, details, background }
}
