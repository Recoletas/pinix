import { readKey } from '../../../../community/content.mjs'
import { data, preview, temporary, readingScope } from './scope'
import { api } from './session'
import { notice } from './navigation'

const localPosKey = (workId) => 'pinix.workpos:' + readingScope() + ':' + workId
export function readLocalPosition(workId) {
  if (temporary.value) return null
  try {
    return JSON.parse(localStorage.getItem(localPosKey(workId)) || 'null')
  } catch {
    return null
  }
}
export function latestPosition(row) {
  if (!row?.chapters?.length) return null
  const valid = (p) => p?.version === row.version && row.chapters.some((c) => c.id === p.chapter)
  const serverPos = valid(data.value.positions?.[row.id]) ? data.value.positions[row.id] : null
  const local = readLocalPosition(row.id)
  const localPos = valid(local) ? local : null
  if (serverPos && localPos) return localPos.time >= serverPos.time ? localPos : serverPos
  return localPos || serverPos
}
export function fromProgress(row) {
  const recent = (c) => Number(data.value.progress[readKey(row, c.id)]) || 0
  const bestCompleted = row.chapters.reduce((best, c) => (recent(c) > recent(best) ? c : best))
  const completedTime = recent(bestCompleted)
  const pos = latestPosition(row)
  if (pos && pos.time >= completedTime) return pos.chapter
  return bestCompleted.id
}
export function reportPosition(
  row,
  { paragraph = null, placement = null, ratio = null, snippet = '' } = {},
  keepalive = false,
) {
  if (!row?.id || !row?.chapter) return
  const now = Date.now()
  const entry = {
    version: row.version,
    chapter: row.chapter,
    paragraph,
    placement,
    ratio,
    snippet,
    time: now,
  }
  if (!temporary.value) {
    try {
      localStorage.setItem(localPosKey(row.id), JSON.stringify(entry))
    } catch {
      if (!keepalive) notice('阅读位置未存到本机，请检查可用空间')
    }
  }
  data.value = {
    ...data.value,
    positions: { ...(data.value.positions || {}), [row.id]: entry },
  }
  if (preview.value) return
  void api(
    '/position',
    { id: row.id, version: row.version, chapter: row.chapter, paragraph, placement, ratio },
    undefined,
    keepalive,
  ).catch((error) => {
    if (!keepalive && error.status !== 401) notice('阅读位置未同步，' + error.message)
  })
}
