import { splitParagraphs } from '@pinax/core/contracts/communityPublication'
import { pictureAnchor, pictureIndex } from '@pinax/core/contracts/communityPictures'

export async function fingerprint(blob) {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function verify(file, blob) {
  if (!blob || blob.size !== file.size || (await fingerprint(blob)) !== file.hash)
    throw Error('原图已移除或内容有变化，请核对图片后再接力。')
}

// Wire positions are relative to the one chapter in the envelope. No old
// excerpts, model prompts, book paths or private world card links cross devices.
export function positionsFor(source, desired, picture) {
  const from = splitParagraphs(source)
  const to = desired === source ? from : splitParagraphs(desired)
  return picture.placements.map(({ placement, after, caption }) => {
    const original = { after, anchor: pictureAnchor(from, after) }
    const index = from === to ? after : pictureIndex(to, original)
    return {
      placement,
      caption,
      index,
      original: index < 0 || from === to ? original : { after: index, anchor: pictureAnchor(to, index) },
    }
  })
}
export async function pickedPictures(media, bookId, row, current) {
  const picks = row.options.filter((p) => p.selected)
  if (!picks.length) return {}
  const available = await media.list(bookId, row.local, current)
  const sources = []
  const pictures = []
  for (const pick of picks) {
    const fresh = available.find((p) => p.id === pick.id)
    if (!fresh || JSON.stringify(fresh.placements) !== JSON.stringify(pick.placements))
      throw Error('插图排版已变化，请重新选择。')
    const blob = await media.read(bookId, row.local, pick.id)
    if (!blob || blob.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|avif|gif)$/.test(blob.type))
      throw Error('请选择 20 MiB 以内的 JPG、PNG、WebP、AVIF 或 GIF 原件。')
    const hash = await fingerprint(blob)
    if (pick.hash && pick.hash !== hash) throw Error('原图内容已变化，请重新选择。')
    let item = pictures.find((p) => p.hash === hash)
    if (!item) {
      sources.push({ id: pick.id, hash })
      item = { hash, type: blob.type, size: blob.size, placements: [] }
      pictures.push(item)
    }
    if (fresh.generated) item.generated = true
    if (!pick.reference) item.placements.push(...fresh.placements)
  }
  return { pictures, sources }
}

export async function uploadPictures(media, link, row, request, report) {
  const { id, side, open, payload } = row.request
  const files = payload.pictures.map(({ hash, type, size }) => ({ hash, type, size }))
  const { missing } = await request('stage', { id, side, open, files })
  for (const [i, hash] of missing.entries()) {
    report?.('发送原图 ' + (i + 1) + ' / ' + missing.length)
    const source = row.sources.find((s) => s.hash === hash)
    if (!source) throw Error('选图记录已变化，请重新选择。')
    let blob
    try {
      blob = await media.read(link.bookId, row.local, source.id)
      await verify(
        files.find((f) => f.hash === hash),
        blob,
      )
    } catch (error) {
      // No envelope was submitted. An absent local original has to be reselected.
      throw Object.assign(error, { reselect: true })
    }
    await request('original/' + hash, blob)
  }
}

export async function receivePictures(media, target, payload, request, guard, report) {
  const proofs = []
  const items = payload.pictures.map((picture) => ({
    picture,
    positions: target.references ? [] : positionsFor(payload.body, target.desired.body, picture),
  }))
  for (const [i, { picture, positions }] of items.entries()) {
    report?.('接收原图 ' + (i + 1) + ' / ' + items.length)
    const fetch = async () => {
      const file = await request('original/' + target.relayId + '/' + picture.hash)
      await verify(picture, file)
      return file.slice(0, file.size, picture.type)
    }
    guard()
    await media.put(target, picture, positions, fetch)
  }
  // Re-open every placement and its binary in the active book, including
  // entries saved before a disconnect. Only then may the server purge them.
  report?.('核对原图和排版…')
  for (const { picture, positions } of items) {
    guard()
    const blob = await media.reopen(target, picture, positions)
    await verify(picture, blob)
    proofs.push(picture.hash)
  }
  return proofs
}
