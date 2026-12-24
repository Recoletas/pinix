import { splitParagraphs } from '../content.mjs'
import { allComments } from './catalog.mjs'
import { rows } from './database.mjs'

const key = (version, chapter) => version + ':' + chapter

// A position belongs to an edition. Only project it onto a different text when
// the passage is unambiguous. Never mutate the original attribution or thread.
function relocate(before, after, index) {
  const text = before?.[index]
  if (!text || !after) return
  const hits = []
  for (const [i, line] of after.entries()) if (line === text) hits.push(i)
  if (hits.length === 1 && before.indexOf(text) === before.lastIndexOf(text)) return hits[0]
  const context = (lines, i) => lines[i - 1] === before[index - 1] && lines[i + 1] === before[index + 1]
  const matching = hits.filter((i) => context(after, i))
  if (matching.length === 1 && !before.some((s, i) => i !== index && s === text && context(before, i)))
    return matching[0]
}

export async function chapterLinks(db, view, works, { chapter = '', studio = false, feed = false } = {}) {
  const targets = new Map(works.map((w) => [w.id, w]))
  const editions = [...view.versions.values()].filter((w) => {
    const target = targets.get(w.id)
    return target && (target.head || target.version === w.version) && view.allowed(w)
  })
  const columns = feed
    ? 'SELECT c.edition,c.chapter,c.created_at,c.owner AS "authorId",c.id,c.reply,c.spoiler_at,c.paragraph FROM comments c'
    : allComments
  const messages = await rows(
    db,
    columns +
      ' WHERE c.edition=ANY($1) AND NOT c.hidden' +
      (chapter ? ' AND c.chapter=$2' : '') +
      ' ORDER BY c.created_at, c.reply NULLS FIRST',
    chapter ? [editions.map((w) => w.version), chapter] : [editions.map((w) => w.version)],
  )
  const comments = view.comments(messages)
  const requests = new Map()
  function need(version, part) {
    requests.set(key(version, part), [version, part])
  }
  function anchor(id, version, part, paragraph, extract) {
    const target = targets.get(id)
    const present = target.chapters.some((c) => c.id === part)
    const same = present && view.sameChapter(id, version, target.version, part)
    if (paragraph != null && (extract || (present && !same))) need(version, part)
    if (paragraph != null && present && !same) need(target.version, part)
    return { id, version, part, paragraph, same, present, to: target.version }
  }
  const threads = messages
    .filter((c) => comments.has(c.id))
    .map((c) => ({
      c,
      a: anchor(view.versions.get(c.edition).id, c.edition, c.chapter, c.paragraph, studio),
    }))
  const forks = []
  for (const item of view.heads.values()) {
    const p = view.plot(item) || item.parent
    if (!p?.chapter || !targets.has(p.id) || (chapter && p.chapter !== chapter) || !view.allowed(item))
      continue
    const parent = view.versions.get(p.version)
    if (!view.allowed(parent)) continue
    const quote = feed && view.seen(parent, p.chapter)
    forks.push({
      id: item.id,
      quote,
      placement: p.placement,
      a: anchor(p.id, p.version, p.chapter, p.paragraph, quote),
    })
  }
  const bookmarks = []
  if (feed)
    for (const [id, p] of Object.entries(view.positions)) {
      if (!targets.has(id) || !view.allowed(view.versions.get(p.version))) continue
      bookmarks.push({ p, a: anchor(id, p.version, p.chapter, p.paragraph, true) })
    }

  const pairs = [...requests.values()]
  const sources = pairs.length
    ? await rows(
        db,
        `SELECT edition,chapter,body FROM passages
     JOIN unnest($1::text[],$2::text[]) AS p(edition,chapter) USING(edition,chapter)`,
        [pairs.map((p) => p[0]), pairs.map((p) => p[1])],
      )
    : []
  const lines = new Map(sources.map((p) => [key(p.edition, p.chapter), splitParagraphs(p.body)]))
  const original = (a) => lines.get(key(a.version, a.part))
  function match(a) {
    if (a.same) return a.paragraph
    if (!a.present || a.paragraph == null) return
    return relocate(original(a), lines.get(key(a.to, a.part)), a.paragraph)
  }
  // Placement alone only identifies the slot. A replacement image at that
  // position must not inherit a reader's bookmark or another work's credit.
  function samePicture(a, placement) {
    if (!a.present || !placement) return
    const image = view.pictures(view.versions.get(a.version), a.part).find((p) => p.placement === placement)
    if (!image || a.to === a.version) return image
    return view
      .pictures(targets.get(a.id), a.part)
      .find((p) => p.placement === placement && p.id === image.id)
  }
  const projected = [],
    history = []
  for (const { c, a } of threads) {
    const paragraph = match(a)
    if (paragraph === undefined && !studio) continue
    const msg = comments.get(c.id)
    const row = { ...msg, workId: a.id, paragraph, sourceVersion: c.edition, sourceParagraph: c.paragraph }
    if (feed && !msg.folded) row.date = c.created_at
    if (studio) {
      if (msg.folded) continue
      row.date = c.created_at
      row.passage = original(a)?.[a.paragraph] || ''
      row.chapterTitle = view.versions.get(c.edition).chapters.find((ch) => ch.id === c.chapter)?.title
    }
    if (paragraph === undefined) history.push(row)
    else projected.push(row)
  }
  const branches = new Map()
  for (const { id, quote, a, placement } of forks) {
    const picture = samePicture(a, placement)
    const paragraph = picture && a.paragraph == null ? null : match(a)
    const matches =
      paragraph !== undefined && (!placement || (picture && (picture.after ?? null) === paragraph))
    const text = quote && original(a)?.[a.paragraph]
    branches.set(id, {
      chapter: a.part,
      matches: Boolean(matches),
      paragraph,
      quotation: text ? Array.from(text).slice(0, 88).join('') + (text.length > 88 ? '…' : '') : '',
    })
  }
  const positions = {}
  for (const { p, a } of bookmarks) {
    if (!a.present) continue
    const paragraph = match(a)
    const placement = samePicture(a, p.placement)
    if (p.placement && !placement) continue
    const text = paragraph != null ? original(a)?.[a.paragraph] : placement?.caption
    positions[a.id] = {
      chapter: a.part,
      version: a.to,
      paragraph: paragraph ?? null,
      placement: placement?.placement || null,
      ratio: a.same ? p.ratio : null,
      time: Number(p.time),
      snippet: text ? Array.from(text).slice(0, 56).join('') + (text.length > 56 ? '…' : '') : '',
    }
  }
  return { comments: projected, history, branches, positions }
}
