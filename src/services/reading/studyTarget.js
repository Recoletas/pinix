import { atOffset } from './textIndex.js'

// Model protocol and automatic consent. Saved book records have a separate,
// unchanged format. The same contract applies to tools and strict JSON.
export const deltaVersion = 2

export function worldMode(item) {
  const capability = item?.world
  const mode = capability?.mode
  return capability?.version === deltaVersion &&
    (mode === 'tools' || mode === 'schema') &&
    capability[mode] === true
    ? mode
    : 'quotes'
}

export const destination = (item) =>
  item?.personal &&
  JSON.stringify([
    item.id,
    item.model,
    item.personal.api,
    item.personal.baseUrl,
    item.personal.authorization,
    worldMode(item),
    item.maxOutputTokens,
  ])

export function crossedChapter(text, previous, span) {
  if (!previous || span[0] > previous[1] || span[0] < previous[0] || span[1] <= previous[1]) return
  const list = text.chapters
  const i = atOffset(list, previous[1] - 1)
  const next = list[i + 1]?.offset
  if (i >= 0 && next < span[1] && span[0] <= next) return [list[i].offset, next]
}
