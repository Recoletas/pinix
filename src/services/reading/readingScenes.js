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

// Keep each journey independent. A stop shared by two sentences does not
// make them one route. An ordinary co-mention never gets a connecting line.
export function scenePassages({ journeys, graph, chapters }, entry, chapter) {
  const titles = new Map(chapters.map((c) => [c.id, c.title]))
  const groups = new Map()
  const seen = new Map()
  const byPlace = entry?.kind === 'place'
  const keep = (actor, stops, at, hit, route) => {
    if (chapter && chapter !== at) return
    if (entry && (byPlace ? !stops.includes(entry) : actor !== entry)) return
    if (!groups.has(actor.id)) groups.set(actor.id, [])
    groups.get(actor.id).push({ actor, stops, hit, route, at, title: titles.get(at) })
  }
  for (const { actor, stops, at, hit } of journeys.slice().reverse()) {
    keep(actor, stops, at, hit, true)
    for (const place of stops) {
      const edge = graph?.nearby.get(actor.id)?.get(place.id)
      if (!edge) continue
      if (!seen.has(edge)) seen.set(edge, new Set())
      // A professional title may precede the name, e.g. "武生许梨".
      // The matching paragraph starts at the person's spelling, not the title.
      seen.get(edge).add(hit.offset + hit.quote.indexOf(hit.person))
    }
  }
  for (const edge of graph?.edges || []) {
    const left = graph.byId.get(edge.a)
    const right = graph.byId.get(edge.b)
    const [actor, place] = left.kind === 'person' ? [left, right] : [right, left]
    if (actor.kind !== 'person' || place.kind !== 'place') continue
    for (const e of edge.evidence) {
      if (!e.mention || !e.text || seen.get(edge)?.has(e.paragraph)) continue
      keep(actor, [place], e.at, { offset: e.paragraph, end: e.end, quote: e.text }, false)
    }
  }
  for (const list of groups.values())
    list.sort((a, b) => Number(b.route) - Number(a.route) || b.hit.offset - a.hit.offset)
  const journeysByName = new Map()
  for (const [name, list] of groups) journeysByName.set(name, list.filter((r) => r.route).length)
  return new Map([...groups].sort(([left, a], [right, b]) =>
    journeysByName.get(right) - journeysByName.get(left) || b.length - a.length,
  ))
}

// The strip spans only chapters already represented in the reading window.
// Split gaps before binning to keep a skipped chapter visibly discontinuous.
export function placeRuns(records, chapters) {
  if (records.length < 5 || chapters.length < 5) return []
  const byPlace = new Map()
  for (const row of records) {
    for (const place of new Set(row.stops)) {
      if (!byPlace.has(place)) byPlace.set(place, { place, rows: [], counts: new Map() })
      const group = byPlace.get(place)
      group.rows.push(row)
      group.counts.set(row.at, (group.counts.get(row.at) || 0) + 1)
    }
  }
  if (byPlace.size < 2) return []
  const width = Math.ceil(chapters.length / 32)
  const list = [...byPlace.values()].sort((a, b) => b.rows.length - a.rows.length)
  for (const group of list) {
    const bars = []
    for (let i = 0; i < chapters.length; i++) {
      const c = chapters[i]
      if (c.gap && i) bars.push(null)
      if (c.gap || i % width === 0) bars.push(0)
      bars[bars.length - 1] += group.counts.get(c.id) || 0
    }
    group.bars = bars.length <= 48 ? bars : []
  }
  return list
}
