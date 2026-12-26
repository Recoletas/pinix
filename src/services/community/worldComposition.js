// The archive and the moment are projections of the same reading window.
// A layout may refer to visible IDs, never supply text or infer a relationship.
export function worldComposition(archive, moment, graph, pure) {
  const { objects, pictures, comic, facts } = archive
  const byId = new Map(objects.map((o) => [o.id, o]))
  if (pure) return { byId, modes: [] }
  const chapter = moment?.chapter?.id
  const here = new Set([moment?.entry, ...(moment?.links || [])].filter(Boolean).map((o) => o.id))
  const recent = (o) => chapter && (o.at === chapter || o.passages?.some((p) => p.chapter === chapter))
  const best = (rows) => rows.find((o) => here.has(o.id)) || rows.find(recent) || rows[0]
  const pins = archive.map
    ? objects.filter((o) => o.kind === 'place' && Number.isFinite(o.x) && Number.isFinite(o.y))
    : []
  const actors =
    graph?.nodes.filter(
      (o) =>
        o.kind === 'person' &&
        [...graph.nearby.get(o.id).values()].some((edge) =>
          edge.evidence.some((e) => e.at || e.label || e.text),
        ),
    ) || []
  // A chapter can contain several exchanges. Prefer the selected passage,
  // then the central person in this chapter, regardless of who spoke first.
  const exchanged = new Set()
  if (chapter) {
    for (const edge of archive.observations || []) {
      if (edge.at === chapter) {
        exchanged.add(edge.a)
        exchanged.add(edge.b)
      }
    }
    for (const f of facts) {
      if (f.at !== chapter || byId.get(f.subject)?.kind !== 'person' || byId.get(f.object)?.kind !== 'person')
        continue
      exchanged.add(f.subject)
      exchanged.add(f.object)
    }
  }
  const active = actors.filter((o) => exchanged.has(o.id))
  const events = objects.filter((o) => o.kind === 'event')
  const targets = { 地图: pins, 关系: actors, 纪事: events, 画页: pictures }
  const opening = archive.opening
  const focus = targets[opening?.mode]?.find((o) => (o.placement || o.id) === opening.focus)
  const suggested = (mode) => opening?.mode === mode && focus
  const actor = suggested('关系') || best(active) || best(actors)
  const place = suggested('地图') || best(pins)
  const event = suggested('纪事') || best(events)
  const media = [...pictures, ...(comic?.panels || [])]
  const modes = [place && '地图', actor && '关系', event && '纪事', media.length && '画页'].filter(Boolean)
  const primary =
    (focus && opening.mode) ||
    (place && here.has(place.id) && '地图') ||
    (active.length && '关系') ||
    (actor && here.has(actor.id) && '关系') ||
    (event && here.has(event.id) && '纪事') ||
    (media.some((p) => p.placement && p.placement === moment?.picture?.placement) && '画页') ||
    modes[0]

  const neighbours = (id) => graph?.nearby.get(id)?.keys() || []
  function context(entry) {
    const ids = new Set(neighbours(entry.id))
    const images = media.filter((p) => p.links.includes(entry.id))
    for (const p of images) for (const id of p.links) ids.add(id)
    // A scene can lead to its participants without creating person-to-person edges.
    if (entry.kind === 'place') {
      for (const id of [...ids]) {
        if (byId.get(id)?.kind !== 'event') continue
        for (const participant of neighbours(id)) ids.add(participant)
      }
    }
    const related = objects.filter((o) => ids.has(o.id) && o.id !== entry.id)
    return { related, illustrated: !!images.length }
  }

  return {
    modes,
    primary,
    byId,
    pins,
    place,
    actor,
    actors,
    event,
    context,
    targets,
    focus,
    picture: suggested('画页'),
  }
}
