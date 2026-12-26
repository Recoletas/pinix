import { computed } from 'vue'
import { circles, fandomKey, fandomName, fandomList, isVisual } from '../../../../community/fandoms.mjs'
import { data, following } from '../../shell/runtime/scope'

export const directory = computed(() => {
  const entries = new Map()
  function add(raw) {
    const name = fandomName(raw)
    const key = fandomKey(name)
    if (!entries.has(key))
      entries.set(key, { name, works: [], category: '读者创建', following: following('fandom', name) })
    return entries.get(key)
  }
  for (const circle of circles) Object.assign(add(circle.name), circle)
  for (const w of data.value.feed) for (const name of w.fandoms || []) add(name).works.push(w)
  for (const f of data.value.follows) if (f.type === 'fandom') add(f.id)
  const blocked = new Set(data.value.blocks.filter((b) => b.type === 'fandom').map((b) => fandomKey(b.id)))
  return [...entries.values()]
    .filter((c) => !blocked.has(fandomKey(c.name)))
    .sort((a, b) => Number(b.following) - Number(a.following) || b.works.length - a.works.length)
})
const byKey = computed(() => new Map(directory.value.map((c) => [fandomKey(c.name), c])))
export const findCircle = (name) => byKey.value.get(fandomKey(fandomName(name)))
export const blockedCircle = (name) =>
  data.value.blocks.find((b) => b.type === 'fandom' && fandomKey(b.id) === fandomKey(fandomName(name)))

// A multiplication sign can be part of a title (SPY×FAMILY). Only split known names.
export function circleTerms(input) {
  const raw = input.trim()
  if (!raw) return []
  const known = (value) => findCircle(value)?.name || blockedCircle(value)?.id
  const exact = known(raw)
  if (exact) return [exact]
  const values = raw.split(/[,，、]/u).flatMap((part) => {
    const pieces = part.split(/×|\s+[xX]\s+/u)
    return pieces.length > 1 && pieces.every(known) ? pieces : [part]
  })
  if (values.some((value) => !fandomName(value))) return []
  return fandomList(values.map((value) => known(value) || value))
}
export const inCircles = (item, names) => names.every((n) => item.fandoms.includes(n))
export const circleWorks = (names) => {
  const works = findCircle(names[0])?.works || []
  return names.length < 2 ? works : works.filter((item) => inCircles(item, names))
}

export function fandomFeed(feed, format, temporary) {
  const works = feed.filter((w) => w.fandoms?.length)
  if (format === '联动') return works.filter((w) => w.fandoms.length > 1)
  if (format === '文字' || format === '图画')
    return works.filter((w) => isVisual(w.kind) === (format === '图画'))
  if (format === '最新') return works.sort((a, b) => new Date(b.date) - new Date(a.date))
  if (temporary) return works
  // Only swap tied neighbours. Keep stronger preferences ahead of discovery.
  for (let i = 1; i + 1 < works.length; i++) {
    const current = works[i],
      next = works[i + 1]
    const repeats = (name) => works[i - 1].fandoms.includes(name)
    if (current.score === next.score && current.fandoms.some(repeats) && !next.fandoms.some(repeats)) {
      works[i] = next
      works[i + 1] = current
    }
  }
  return works
}
