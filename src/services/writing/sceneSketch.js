import { sha256HexOfText } from '@pinax/core/domain/contentHash'
import { layoutOf, atParagraph, positioned, withPlacement } from './chapterPictures'
import { library } from './privateLibrary'
import { checkedPhoto, preparePhoto } from './privatePictures'
import { normalizeBinary } from '../media/browserMediaBinaryStore'

export function sketchPassage(row, cursor, omitText = false) {
  const body = row.value.content
  const layout = layoutOf(row.value, cursor)
  const span = omitText
    ? { start: cursor.end, end: cursor.end }
    : cursor.start === cursor.end
      ? layout.ranges[layout.selected] || cursor
      : cursor
  const { start, end } = span
  const text = body.slice(start, end)
  return {
    text,
    start,
    end,
    layout,
    before: body.slice(Math.max(0, start - 600), start).replace(/^[\uDC00-\uDFFF]/u, ''),
    after: body.slice(end, end + 600).replace(/[\uD800-\uDBFF]$/u, ''),
  }
}

export function sketchMatches(details, passage, target) {
  return (
    passage &&
    target &&
    details.revision === (target.chapterRevision ?? target.noteRevision ?? 0) &&
    details.world === target.worldRevision &&
    details.start === passage.start &&
    details.end === passage.end &&
    details.hash === sha256HexOfText(passage.text)
  )
}

// Encode pixels only. Original bytes, filename, orientation tags and GPS never
// enter the model request. The author sees the same reduced frame before sending.
export async function previewFrame(photo) {
  const file = await checkedPhoto(await library.readPhoto(photo), photo)
  return reduceFrame(file)
}
export async function reduceFrame(file) {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  } finally {
    image.close()
  }
}

export async function generatedFrame(data) {
  return reduceFrame(await normalizeBinary(data))
}

export async function sketchImage(data) {
  const blob = await normalizeBinary(data)
  return { blob, photo: { ...(await preparePhoto(blob)), generated: true } }
}

// Store an existing original once, even if the same candidate is recovered
// after an interrupted dismissal or reused in a different paragraph.
export function takeSketch(photos, { blob, photo }, layout) {
  const old = photos.find((p) => p.hash === photo.hash)
  const next = old ? photos : [...photos, photo]
  const reference = old || photo
  if (layout && !positioned(layout, [reference]).some((p) => p.index === layout.selected)) {
    const image = atParagraph(layout, layout.selected)
    return {
      photos: withPlacement(next, reference, [...(reference.placements || []), image]),
      blob: old ? null : blob,
    }
  }
  return { photos: next, blob: old ? null : blob }
}
