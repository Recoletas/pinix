// The caller supplies a projected edition, never the combined /home archive.
// A mention can locate a paragraph. Only an explicit fact can identify who knew it.
const terms = (object) => [object.name, ...object.aliases].filter((s) => s.trim().length >= 2)

export function readingReferences({ root, row, chapter, archive, chapters, media, passages, paragraphs }) {
  const { objects, facts, pictures } = archive
  const names = new Map(objects.map((o) => [o.id, o.name]))
  const titles = new Map(chapters.map((ch) => [ch.id, ch.title]))
  const order = new Map(chapters.map((ch, i) => [ch.id, i]))
  const byChapter = (a, b) => (order.get(a.at) ?? -1) - (order.get(b.at) ?? -1)
  const text = paragraphs.join('\n')
  const direct = new Set([...(row.related || []), ...row.characters, ...media.flatMap((p) => p.links)])
  for (const o of objects) {
    if (terms(o).some((t) => text.includes(t))) direct.add(o.id)
  }
  const linked = new Set(direct)
  for (const o of objects) {
    if (direct.has(o.id) || o.related.some((id) => direct.has(id))) {
      linked.add(o.id)
      for (const id of o.related) linked.add(id)
    }
  }
  const ties = archive.ties?.filter((r) => r.members.some((id) => direct.has(id)))
  for (const r of ties || []) for (const id of r.members) linked.add(id)
  const scopedFacts = facts.filter((f) =>
    [f.subject, f.object, ...f.knownBy].some((id) => id && linked.has(id)),
  )
  for (const f of scopedFacts) {
    for (const id of [f.subject, f.object, ...f.knownBy]) if (id) linked.add(id)
  }
  const relevant = objects.filter((o) => linked.has(o.id)).sort(byChapter)
  if (!relevant.length) return
  const plates = pictures
    .filter((pic) => pic.links.some((id) => linked.has(id)))
    .map((p) => ({ ...p, links: p.links.filter((id) => linked.has(id)) }))
  const places = relevant.filter((o) => o.kind === 'place')
  const unlockedHere = (at) => Boolean(row.id === root.id && chapter && at === chapter && titles.has(at))

  function mentions(object) {
    const lines = new Map()
    const add = (id, paragraph, quote) => {
      const key = id + ':' + paragraph
      if (lines.has(key)) return
      const points =
        object.kind === 'person'
          ? places
              .filter((p) => terms(p).some((t) => quote.includes(t)))
              .map(({ id, name }) => ({ id, name }))
          : []
      const chars = Array.from(quote)
      lines.set(key, {
        chapter: id,
        chapterTitle: titles.get(id),
        paragraph,
        quote: chars.length > 96 ? chars.slice(0, 96).join('') + '…' : quote,
        places: points,
      })
    }
    for (const p of object.passages || []) add(p.chapter, p.paragraph, p.quote)
    const tokens = terms(object)
    if (passages && tokens.length) {
      for (const { id } of chapters) {
        if (lines.size >= 10) break
        const body = passages.get(id) || []
        for (let i = 0; i < body.length && lines.size < 10; i++) {
          if (tokens.some((t) => body[i].includes(t))) add(id, i, body[i])
        }
      }
    }
    return [...lines.values()].sort(
      (a, b) => order.get(a.chapter) - order.get(b.chapter) || a.paragraph - b.paragraph,
    )
  }
  return {
    id: root.id,
    version: root.version,
    title: root.title,
    author: root.author,
    credit: root.credit,
    chapter: row.id === root.id ? chapter : '',
    chapters: chapters.map(({ id, title }) => ({ id, title })),
    map: places.some((o) => Number.isFinite(o.x)) ? archive.map : '',
    pictures: plates,
    ...(ties?.length && { ties }),
    ...(archive.observations && {
      observations: archive.observations.filter(m => linked.has(m.a) && linked.has(m.b)),
    }),
    ...(archive.comic && plates.some(p=>p.placement===archive.comic.placement) &&
      archive.comic.panels.every(p=>p.links.every(id=>linked.has(id))) && {comic:archive.comic}),
    objects: relevant.map((o) => ({
      ...o,
      unlockedHere: unlockedHere(o.at),
      related: o.related.filter((id) => linked.has(id)),
      pictures: plates.filter((p) => p.links.includes(o.id)),
      passages: mentions(o),
    })),
    facts: scopedFacts.sort(byChapter).map((f) => ({
      ...f,
      name: names.get(f.subject),
      objectName: names.get(f.object) || '',
      chapterTitle: titles.get(f.at) || '',
      unlockedHere: unlockedHere(f.at),
    })),
  }
}
