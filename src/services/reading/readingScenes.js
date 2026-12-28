// These are views of the current reading window. A chapter without an
// extracted event shows an actual occurrence, never a synthetic synopsis.
export function readingScenes({ chapters, objects, world, rules }) {
  const byChapter = new Map(chapters.map((ch) => [ch.id, { ...ch, entries: [], points: [] }]))
  const places = []
  for (const obj of objects) {
    if (obj.kind === 'place') places.push(obj)
    if (obj.kind === 'concept') continue
    for (const [id, visit] of obj.trail) {
      const page = byChapter.get(id)
      page.points.push(visit)
    }
  }
  const settings = rules.map((hit) => ({ hit }))
  for (const change of world.records) {
    const hit = change.sources.at(-1)
    if (change.kind === 'rule') settings.push({ hit, change })
    if (change.kind !== 'event' && change.kind !== 'relation') continue
    const page = chapters.find((c) => hit.offset >= c.start && hit.end <= c.end)
    if (page) byChapter.get(page.id).entries.push({ hit, change })
  }
  const history = [...byChapter.values()].filter((p) => p.entries.length || p.points.length).reverse()
  for (const page of history) {
    page.points.sort((a, b) => b.count - a.count || a.first.offset - b.first.offset)
    page.entries.sort((a, b) => a.hit.offset - b.hit.offset)
  }
  places.sort((a, b) => b.last.offset - a.last.offset)
  settings.sort((a, b) => b.hit.offset - a.hit.offset)
  const modes = ['线索']
  if (places.length) modes.push('地点')
  if (history.length > 1 || history[0]?.entries.length) modes.push('纪事')
  if (settings.length) modes.push('设定')
  return { places, settings, history, modes }
}
