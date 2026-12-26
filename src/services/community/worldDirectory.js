import { ties } from '../../../shared/publicConnections'

// A view of one readerArchive response. Never mix full-work metadata, other
// editions or a previous reading window into the directory.
export function worldDirectory(book, archive) {
  const { objects, facts, pictures, comic } = archive
  const index = new Map(objects.map((o) => [o.id, o]))
  const chapters = new Map(book.chapters.map((ch, i) => [ch.id, { ...ch, order: i }]))
  const byKind = (kind) => objects.filter((o) => o.kind === kind)
  const people = byKind('person')
  const places = byKind('place')
  const items = byKind('concept')
  const events = byKind('event')
  const labels = [
    [places, '地点'],
    [people, '人物'],
    [events, '纪事'],
    [items, '博物'],
  ]
  const progress = labels
    .filter(([group]) => group.length)
    .map(([group, unit]) => unit + ' ' + group.length)
    .join('　·　')

  const art = new Map(),
    panels = new Map()
  for (const pic of pictures) for (const id of pic.links) if (!art.has(id)) art.set(id, pic)
  for (const panel of comic?.panels || [])
    for (const id of panel.links) if (!panels.has(id)) panels.set(id, panel)
  const source = (o) => {
    const line = panels.get(o.id)
    const point =
      line && comic?.chapter === o.at
        ? { chapter: o.at, paragraph: line.paragraph }
        : o.passages?.find((p) => p.chapter === o.at) || o.passages?.[0]
    const chapter = chapters.get(point?.chapter || o.at)
    return chapter && { chapter, paragraph: point?.paragraph, quote: point?.quote }
  }
  const timeline = events
    .map((o) => ({
      entry: o,
      source: source(o),
      panel: panels.get(o.id),
      art: art.get(o.id),
      cast: (o.related || []).map((id) => index.get(id)).filter((e) => e?.kind === 'person'),
    }))
    .sort((a, b) => {
      const order = (e) => chapters.get(e.entry.at)?.order ?? e.source?.chapter.order ?? Infinity
      return order(a) - order(b) || (a.source?.paragraph ?? Infinity) - (b.source?.paragraph ?? Infinity)
    })

  // A person may be connected through a shared event. Never invent a faction
  // from co-occurrence or treat a witness as a party to a relationship.
  const connections = new Map(people.map((o) => [o.id, new Set()]))
  function join(ids) {
    const members = ids.filter((id) => connections.has(id))
    for (const id of members) for (const other of members) if (other !== id) connections.get(id).add(other)
  }
  const bonds = new Map()
  for (const { members, type } of archive.ties || []) {
    join(members)
    for (const id of members)
      if (!bonds.has(id))
        bonds.set(id, {
          label: ties[type],
          names: members.filter((n) => n !== id).map((n) => index.get(n).name),
        })
  }
  for (const { cast } of timeline) join(cast.map((p) => p.id))
  for (const f of facts) join([f.subject, f.object])
  for (const p of people) for (const id of p.related || []) join([p.id, id])
  const ordered = new Set()
  for (const p of people) {
    if (ordered.has(p.id)) continue
    const group = new Set([p.id])
    for (const id of group) {
      ordered.add(id)
      for (const other of connections.get(id)) group.add(other)
    }
  }
  const cast = [...ordered].map((id) => {
    const entry = index.get(id)
    const names = [...connections.get(id)].map((other) => index.get(other).name)
    const alias = entry.aliases?.find((s) => s !== entry.name && !entry.text.includes(s))
    return { entry, alias, names, bond: bonds.get(id) }
  })
  return { places, cast, timeline, items, progress, source, art }
}
