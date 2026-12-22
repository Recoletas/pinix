import { api } from './state'
import {
  fingerprintDocument,
  applyAuthoringText,
} from '../services/agents/authoring/authoringTextTransaction'

export const trialHints = {
  rewrite: '保持原意，语气更克制',
  continue: '沿用当前视角，接写一小段',
  check: '核对人物此时所知、行为和已确认设定',
}

// Range offsets and limits follow the native text control and the server's UTF-16 counts.
export function trialSelection(body, start, end, chapter) {
  const text = body.slice(start, end)
  if (text.length > 3000) throw Error('请选择 3,000 字以内的段落')
  return {
    text,
    start,
    end,
    ...(chapter && { chapter, anchor: fingerprintDocument(body) }),
    before: body.slice(Math.max(0, start - 750), start).replace(/^[\uDC00-\uDFFF]/u, ''),
    after: body.slice(end, end + 750).replace(/[\uD800-\uDBFF]$/u, ''),
  }
}

export function trialEdit({ mode, start, end, value }) {
  return { start: mode === 'rewrite' ? start : end, end, replacement: value }
}
export function draftTrialEdit(body, variation) {
  if (body == null) return
  const { id, original, anchor, start, end } = variation
  const revision = fingerprintDocument(body)
  if (
    start < 0 ||
    end < start ||
    end > body.length ||
    body.slice(start, end) !== original ||
    (anchor ? anchor !== revision : !original && body !== '')
  )
    return
  const edit = trialEdit(variation)
  const { document } = applyAuthoringText(
    { text: body, revision },
    { requestId: id, from: edit.start, to: end, text: edit.replacement },
  )
  return { body: document.text, left: edit.start, right: edit.start + edit.replacement.length }
}
export const trialQuota = (signal) => api('/trial', undefined, signal)
export const trialText = (body, signal) =>
  api('/trial', body, AbortSignal.any([signal, AbortSignal.timeout(45000)]))
