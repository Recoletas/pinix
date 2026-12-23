import { z } from 'zod'
import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { catalog } from './catalog.mjs'
import { pool, check } from './database.mjs'
import { prepareImages } from './media.mjs'
import { attachment, requirePictureWriting, visualInput } from './visualInputs.mjs'

export const sceneKey = z.string().regex(/^[a-f0-9]{64}$/u)
const key = z.string().min(1).max(128)
const context = z.string().max(600).default('')
export const previewImage = z.string().min(1).max(2100000)
export async function previewBytes(base64) {
  const [pic] = await prepareImages(Buffer.from(base64, 'base64'))
  check(pic.width <= 1024 && pic.height <= 1024, '请使用缩小后的参考图。', 422)
  return pic.data
}
const common = visualInput.pick({ id: true, hash: true, instruction: true }).extend({
  scene: sceneKey,
  start: z.int().nonnegative(),
  revision: z.int().nonnegative(),
  text: z.string().max(3000),
  model: z.string().min(1).max(200),
  appearance: z.string().max(600).default(''),
  world: z.int().nonnegative(),
  source: z
    .strictObject({
      id: key,
      version: key,
      chapter: key,
      at: z.string().max(128).optional(),
      actor: z.string().max(128).optional(),
    })
    .optional(),
  reference: z
    .union([z.strictObject({ preview: previewImage }), z.strictObject({ placement: key })])
    .optional(),
})
export const sceneInput = z.discriminatedUnion('kind', [
  common.extend({ kind: z.enum(['draw', 'compare']) }),
  common.extend({ kind: z.literal('write'), before: context, after: context }),
])

// The selected passage and reduced reference travel to the provider only.
// The receipt stores enough to check the same selection on this device.
export async function sceneMaterial(req, input, services) {
  const { text, hash, kind, reference, start, revision, world, source, appearance } = input
  check(sha256HexOfText(text) === hash, '选段已经变化，请重新核对。', 409)
  if (kind === 'draw')
    check(text.trim() || input.instruction || appearance.trim(), '请先描述想画的场景。', 422)
  if (kind === 'compare') check(text.trim(), '请先选中要对照的原文。', 422)
  let bytes
  if (source) {
    const view = await catalog(pool, req)
    const origin = view.get(source.id, source.version)
    const allowed = await services.context(req, source, view)
    check(allowed.policy.ai && allowed.policy.fork, '原作未开放二创或 AI 辅助。', 403)
    if (reference?.placement) bytes = await attachment(req.user.id, reference, view, origin, source)
  }
  if (reference?.placement) check(bytes, '无法确认原作图片的参考授权。', 403)
  if (reference?.preview) bytes = await previewBytes(reference.preview)
  check(kind === 'draw' || bytes, '请选择要对照的图片。', 422)
  const details = { hash, start, end: start + text.length, revision, world }
  const background = appearance && '作者指定的外观：' + appearance
  if (kind !== 'write') return { text, bytes, background, details }
  const messages = services.trialMessages(
    {
      mode: text.trim() ? 'rewrite' : 'continue',
      text,
      before: input.before,
      after: input.after,
      selected: [],
      instruction: [
        background,
        text.trim()
          ? '保留原有的人物、事件和视角，用两三句改写选段。'
          : '从照片中取一处可见的细节，写两三句小说正文。',
        input.instruction,
      ]
        .filter(Boolean)
        .join('\n'),
    },
    { objects: [], facts: [] },
  )
  return { text, bytes, details, messages: requirePictureWriting(messages) }
}
