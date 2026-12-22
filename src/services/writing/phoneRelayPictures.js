import { pictureIndex } from '@pinax/core/contracts/communityPictures'
import { chapterKey } from './privateLibrary'
import { checkedPhoto, photoReference, preparePhoto } from './privatePictures'
import { layoutOf, positioned } from './chapterPictures'

export function phoneRelayPictures(library, guard) {
  const chapter = (bookId, id) => library.read(chapterKey(bookId, id))
  async function latest({ bookId, local, desired }) {
    const row = await chapter(bookId, local)
    if (row.value.content !== desired.body || row.value.title !== desired.title)
      throw Error('本机章节已变化，请重新核对插图。')
    return row
  }
  function list(_, __, { entry }) {
    if (!entry.photos.length) return []
    const layout = layoutOf(entry.value)
    return entry.photos.map((photo) => {
      const placed = positioned(layout, [photo])
      return {
        id: photo.id,
        hash: photo.hash,
        size: photo.size,
        generated: photo.generated,
        skipped: placed.filter((p) => p.index < 0).length,
        placements: placed
          .filter((p) => p.index >= 0)
          .map(({ image, index }) => ({
            placement: image.placement,
            after: index,
            caption: image.caption,
          })),
      }
    })
  }
  async function read(bookId, id, photoId) {
    const photo = (await chapter(bookId, id)).photos.find((p) => p.id === photoId)
    if (!photo) throw Error('本章已移除这张参考图。')
    return checkedPhoto(await library.readPhoto(photo), photo)
  }
  async function existing(hash) {
    return library.snapshot(async (tx) => {
      const head = (await tx.list()).find((h) => h.images?.includes(hash))
      if (head) return (await tx.read(head.key)).photos.find((p) => p.hash === hash)
    })
  }
  async function put(target, file, positions, fetch) {
    const row = await latest(target)
    const current = row.photos.find((p) => p.hash === file.hash)
    const source = current || (await existing(file.hash))
    const blob = source ? null : await fetch()
    const photo = current
      ? { ...current }
      : source
        ? { ...photoReference(source), id: crypto.randomUUID() }
        : await preparePhoto(blob)
    if (file.generated) photo.generated = true
    if (positions.length) {
      const layout = layoutOf(row.value)
      const placements = [...(photo.placements || [])]
      for (const item of positions) {
        const i = placements.findIndex((p) => p.placement === item.placement)
        if (i < 0 && row.photos.some((p) => p.placements?.some((x) => x.placement === item.placement)))
          throw Error('本机这一处已换图。可选择只收原图，保留本机排版。')
        const previous = placements[i]
        if (
          previous &&
          previous.caption === item.caption &&
          pictureIndex(layout.lines, previous) === item.index
        )
          continue
        const next = {
          placement: item.placement,
          caption: item.caption,
          ...item.original,
          chapter: target.local,
          revision: row.value.revision + 1,
          nodeId: layout.ranges[item.index]?.nodeId,
          links: previous?.links || [],
        }
        if (previous) placements[i] = next
        else placements.push(next)
      }
      photo.placements = placements
    }
    if (current && JSON.stringify(photo) === JSON.stringify(current)) return
    const photos = current ? row.photos.map((p) => (p === current ? photo : p)) : [...row.photos, photo]
    guard()
    await library.save(row, {
      title: row.value.title,
      content: row.value.content,
      cursor: row.cursor,
      photos,
      originals: blob ? new Map([[file.hash, blob]]) : undefined,
    })
  }
  async function reopen(target, file, positions) {
    await library.flush()
    const row = await latest(target)
    const photo = row.photos.find((p) => p.hash === file.hash)
    const saved = photo && positioned(layoutOf(row.value), [photo])
    if (
      !photo ||
      (file.generated && !photo.generated) ||
      !positions.every((p) =>
        saved.some(
          (r) => r.index === p.index && r.image.placement === p.placement && r.image.caption === p.caption,
        ),
      )
    )
      throw Error('本机插图位置未保存，请重新核对。')
    return library.readPhoto(photo)
  }
  return { list, read, put, reopen }
}
