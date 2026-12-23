import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { pictureIndex, placePicture } from '@pinax/core/contracts/communityPictures'
import { manuscriptParagraphs } from './manuscriptText'

// Positions refer to the saved source. A node ID may suggest a changed line for
// review, but can never authorise adopting a different quote on its own.
export function layoutOf(chapter, selection) {
  const lines = splitParagraphs(chapter.content)
  const blocks = chapter.editorDocument ? manuscriptParagraphs(chapter.editorDocument) : []
  const ranges = []
  let offset = 0,
    block = 0
  const cursor = selection ? Math.max(selection.start, selection.end - 1) : -1
  let selected = -1
  for (const [i, text] of lines.entries()) {
    const start = chapter.content.indexOf(text, offset)
    offset = start + text.length
    while (blocks[block]?.end <= start) block++
    const node = blocks[block]?.node
    ranges.push({ start, end: offset, nodeId: node?.attrs.nodeId })
    if (cursor >= start && cursor <= offset) selected = i
    // A caret before the full-width indentation still belongs to this paragraph.
    if (cursor >= 0 && cursor < start && cursor > chapter.content.lastIndexOf('\n', start - 1)) selected = i
  }
  return { lines, ranges, selected, chapter: chapter.id, revision: chapter.revision }
}
export function atParagraph(layout, index, current) {
  const { lines, ranges, chapter, revision } = layout
  const image = current ? { ...current } : { placement: crypto.randomUUID(), caption: '', links: [] }
  placePicture(image, lines, index)
  return { ...image, chapter, revision, nodeId: ranges[index].nodeId }
}
export function positioned(layout, photos) {
  return photos
    .flatMap((photo) =>
      (photo.placements || []).map((image) => {
        const index = pictureIndex(layout.lines, image)
        let proposal = -1
        if (index < 0 && image.nodeId) {
          const hits = layout.ranges.flatMap((line, i) => (line.nodeId === image.nodeId ? [i] : []))
          if (hits.length === 1) proposal = hits[0]
        }
        return { photo, image, index, proposal }
      }),
    )
    .sort((a, b) => a.index - b.index)
}

export function withPlacement(photos, photo, images) {
  return photos.map((p) => {
    if (p.id !== photo.id) return p
    const next = { ...p }
    if (images.length) next.placements = images
    else delete next.placements
    return next
  })
}

// Keep only fields that can be opened in a local chapter. Blob paths come
// from this device, not the archive.
export function readPlacement(raw, chapter) {
  const { placement, after, anchor, caption, links, revision, nodeId } = raw
  const hash = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
  if (
    !chapter ||
    raw.chapter !== chapter ||
    !placement ||
    typeof placement !== 'string' ||
    !Number.isSafeInteger(after) ||
    after < 0 ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !anchor?.quote ||
    typeof anchor.quote !== 'string' ||
    ![anchor.hash, anchor.before, anchor.next].every(hash) ||
    (anchor.sequence !== undefined && !hash(anchor.sequence)) ||
    typeof caption !== 'string' ||
    !Array.isArray(links) ||
    links.some((x) => typeof x !== 'string') ||
    (nodeId != null && typeof nodeId !== 'string')
  )
    throw Error('插图位置不完整，请核对备份。')
  const { quote, hash: line, before, next, sequence } = anchor
  return {
    placement,
    chapter,
    after,
    anchor: { quote, hash: line, before, next, ...(sequence && { sequence }) },
    caption,
    links,
    revision,
    nodeId,
  }
}
