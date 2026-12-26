import { readKey } from '../../../community/content.mjs'

// One stop per world. Work only with the public edition and its projected archive.
export function readingMoments({ feed, worlds, progress }, workId, through) {
  const branches = new Map()
  for (const response of feed) {
    if (!response.quotation || !response.parent || !response.plot) continue
    const id = response.parent.id
    if (!branches.has(id)) branches.set(id, [])
    branches.get(id).push(response)
  }
  const entries = []
  for (const work of feed) {
    if (work.id !== work.world || (workId && work.id !== workId)) continue
    const archive = worlds[work.id]
    const objects = archive?.objects || []
    const completed = through
      ? work.chapters.slice(0, work.chapters.findIndex((c) => c.id === through) + 1).filter((c) => c.read).reverse()
      : work.chapters.filter((c) => c.read).sort((a, b) => progress[readKey(work, b.id)] - progress[readKey(work, a.id)])
    let moment
    for (const chapter of completed) {
      const detail = atChapter(work, chapter.id, archive, branches.get(work.id) || [])
      if (!detail) continue
      moment = { work, chapter, time: progress[readKey(work, chapter.id)], ...detail }
      break
    }
    if (moment) entries.push(moment)
    else if (work.excerpt && objects.length) {
      const open = objects
        .filter((o) => !o.at)
        .sort((a, b) => Number(b.kind === 'place') - Number(a.kind === 'place'))
      if (open.length) entries.push({ work, text: work.excerpt, links: open.slice(0, 2) })
    }
  }
  return entries.sort((a, b) => (b.time || 0) - (a.time || 0))
}

function atChapter(work, chapter, archive, responses) {
  const objects = archive?.objects || []
  const lines = new Map()
  for (const object of objects) {
    for (const p of object.passages || []) {
      if (p.chapter !== chapter || !p.quote) continue
      const line = lines.get(p.paragraph) || { text: p.quote, paragraph: p.paragraph, links: [] }
      line.picture ||= p.picture
      line.links.push(object)
      lines.set(p.paragraph, line)
    }
  }
  for (const response of responses) {
    const { parent, plot } = response
    if (plot.chapter !== chapter) continue
    // After a revision only the server's successfully relocated paragraph is valid.
    const paragraph =
      parent.version === work.version
        ? plot.paragraph
        : parent.currentVersion === work.version
          ? plot.currentParagraph
          : undefined
    if (!Number.isInteger(paragraph) || paragraph < 0) continue
    const line = lines.get(paragraph) || { text: response.quotation, paragraph, links: [] }
    if (!line.response || (plot.kind === 'scene_art' && line.response.plot.kind !== 'scene_art'))
      line.response = response
    lines.set(paragraph, line)
  }
  if (lines.size) {
    const choices = [...lines.values()]
    return choices.find((line) => line.response && line.links.length) || choices[0]
  }
  const event = objects.find((o) => o.at === chapter && o.kind === 'event' && o.text)
  if (event)
    return { entry: event, text: event.text, links: objects.filter((o) => event.related.includes(o.id)) }
  const fact = archive?.facts.find((f) => f.at === chapter)
  if (fact) {
    const subject = objects.find((o) => o.id === fact.subject)
    return { entry: subject, text: fact.text, links: objects.filter((o) => o.id === fact.object) }
  }
  const entry = objects.find((o) => o.at === chapter && o.text)
  if (entry) return { entry, text: entry.text, links: [] }
}
