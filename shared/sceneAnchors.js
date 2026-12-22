import { normalizeStoryClock } from '@pinax/core/memory/ledger/storyClock'

export const SCENE_ANCHOR_SCHEMA_VERSION = 1
export const MAX_AUTHORING_PRESENT_CHARACTERS = 8

function stableString(value) {
  return String(value ?? '').trim()
}

// 确定性 ID（同输入同输出，跨会话可复算）。
function deterministicId(seed) {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `anchor-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

// A book's ledger uses signed, discrete ordinals on its default timeline.
// Free-text calendar labels have no automatic numeric interpretation.
export function sceneStoryAt(value) {
  if (Number.isSafeInteger(value)) return value
  if (typeof value !== 'string' || !/^[+-]?\d+$/.test(value.trim())) return null
  const point = Number(value)
  return Number.isSafeInteger(point) ? point : null
}

export function sceneTimeLabel(time, ordinalLabel) {
  const label = stableString(time?.label || time?.period)
  const point = sceneStoryAt(time?.storyAt)
  return [label, time?.storyClock ? (time.clockLabel || [time.storyClock.timelineId, time.storyClock.eraId].join(' · ')) : '', point == null ? '' : ordinalLabel + ' ' + point].filter(Boolean).join(' · ')
}

export function normalizeSceneAnchor(input = {}) {
  const source = input && typeof input === 'object' ? input : {}
  const unitId = stableString(source.unitId)
  if (!unitId) {
    return { status: 'invalid', unitId: '', worldbookId: '', presentCharacterIds: [], plannedCharacterIds: [] }
  }
  const seen = new Set()
  const presentCharacterIds = (Array.isArray(source.presentCharacterIds) ? source.presentCharacterIds : [])
    .map((id) => stableString(id))
    .filter(Boolean)
    .filter((id) => (seen.has(id) ? false : (seen.add(id), true)))
  // V5 领域语义：planned = “安排下一段入场”。约束下一次推演/大纲 intent，
  // 不立即改变当前现场；采纳兑现后由页面移入 presentCharacterIds。
  const plannedSeen = new Set()
  const plannedCharacterIds = (Array.isArray(source.plannedCharacterIds) ? source.plannedCharacterIds : [])
    .map((id) => stableString(id))
    .filter(Boolean)
    .filter((id) => (plannedSeen.has(id) ? false : (plannedSeen.add(id), true)))
    .filter((id) => (presentCharacterIds.includes(id) ? false : true))
  const clock = normalizeStoryClock(source.time?.storyClock)
  const storyAt = clock && sceneStoryAt(source.time?.storyAt)
  return Object.freeze({
    schemaVersion: SCENE_ANCHOR_SCHEMA_VERSION,
    id: stableString(source.id) || deterministicId(`${unitId}\u0000${stableString(source.worldbookId)}`),
    unitId,
    worldbookId: stableString(source.worldbookId),
    castMode: source.castMode === 'auto' ? 'auto' : 'manual',
    presentCharacterIds,
    plannedCharacterIds,
    ...(stableString(source.eventId) && { eventId: stableString(source.eventId) }),
    locationId: stableString(source.locationId),
    viewpointCharacterId: stableString(source.viewpointCharacterId),
    time: {
      label: stableString(source.time?.label),
      period: stableString(source.time?.period),
      ...(storyAt === null ? {} : { storyAt }),
      ...(clock && clock.timelineId !== 'default' ? { storyClock: clock, clockLabel: stableString(source.time?.clockLabel) } : {})
    },
    status: stableString(source.status),
    staleReason: stableString(source.staleReason),
    source: stableString(source.source)
  })
}

export function normalizeSceneAnchors(input) {
  const list = Array.isArray(input) ? input : []
  const anchors = []
  const seenUnits = new Set()
  for (const item of list) {
    const anchor = normalizeSceneAnchor(item)
    if (anchor.status === 'invalid') continue
    // 同一单元只保留一个锚点：后来者覆盖。
    if (seenUnits.has(anchor.unitId)) {
      const index = anchors.findIndex((existing) => existing.unitId === anchor.unitId)
      anchors.splice(index, 1, anchor)
      continue
    }
    seenUnits.add(anchor.unitId)
    anchors.push(anchor)
  }
  return anchors
}

// Scene order follows the manuscript, including chapters whose text is not loaded.
export function orderedScenes(anchors, unitIds, worldbookId) {
  const byUnit = new Map(normalizeSceneAnchors(anchors).map(row => [row.unitId, row]))
  return unitIds.map(id => byUnit.get(id)).filter(row => row && !row.status && row.worldbookId === worldbookId)
}

export function mapPoint(binding) {
  if (binding?.status !== 'confirmed' || !Number.isFinite(binding.x) || !Number.isFinite(binding.y)) return
  return { mapId: binding.mapId, name: binding.mapName, x: binding.x, y: binding.y }
}

// Compare adjacent recorded appearances in manuscript order. Ordinals are
// comparable within one clock only and never represent elapsed minutes.
function orderHint(earlier, later) {
  const a = normalizeStoryClock(earlier.storyClock)
  const b = normalizeStoryClock(later.storyClock)
  if (!a || !b || a.timelineId !== b.timelineId || a.eraId !== b.eraId ||
    !Number.isSafeInteger(earlier.storyAt) || !Number.isSafeInteger(later.storyAt)) return
  if (earlier.storyAt === later.storyAt) return '同一故事时点登记在不同地点'
  if (earlier.storyAt > later.storyAt) return '故事时点早于上次出场'
}

export function sceneHistoryPage({ actorId, coActorId, locationId, offset = 0 }, chapters, resolve, readScenes) {
  const scenes = []
  let total = 0, skippedChapters = 0, later = null
  for (let c = chapters.length - 1; c >= 0; c--) {
    const chapter = chapters[c]
    const rows = readScenes(chapter)
    if (!rows) {
      skippedChapters++
      later = null
      continue
    }
    for (let i = rows.length - 1; i >= 0; i--) {
      const scene = rows[i]
      if (actorId && !scene.presentCharacterIds.includes(actorId)) continue
      const matches = (!locationId || scene.locationId === locationId) &&
        (!coActorId || scene.presentCharacterIds.includes(coActorId))
      const include = matches && total >= offset && scenes.length < 8
      if (matches) total++
      if (!later && !include) continue
      const { label, period, storyAt, storyClock } = scene.time
      const row = {
        chapterId: chapter.chapterId, title: chapter.title, sceneId: scene.id,
        time: { label: label || period, storyAt, storyClock },
        location: resolve(scene.locationId, 'location')
      }
      // Check the preceding appearance even across page and query boundaries.
      if (later && row.location && later.location && row.location.id !== later.location.id) {
        later.previousPlace = { ...row, recheck: orderHint(row.time, later.time) }
      }
      later = null
      if (!include) continue
      if (scene.eventId) row.event = resolve(scene.eventId, 'event')
      row.present = scene.presentCharacterIds.map(id => resolve(id, 'character')).filter(Boolean)
      scenes.push(row)
      if (actorId && row.location) later = row
    }
  }
  return { scenes, total, skippedChapters, nextOffset: offset + scenes.length < total ? offset + scenes.length : null }
}
