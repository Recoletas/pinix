import { library } from './privateLibrary'
import { preparePhoto } from './privatePictures'

// The artwork is an ordinary private attachment. Only the link to that file
// and the positions on that particular drawing belong to the worldbook.
export async function setPrivateMap({ target, atlas }, blob) {
  const photo = blob && (await preparePhoto(blob))
  if (photo?.hash === atlas?.hash) return
  return library.editWorld(
    target,
    ({ row }) => {
      const shared = row.value.entries.some((e) => e.referenceHash === atlas?.hash)
      if (atlas && !shared) row.photos = row.photos.filter((p) => p.hash !== atlas.hash)
      if (!photo) {
        delete row.value.pinixMap
        return
      }
      if (!row.photos.some((p) => p.hash === photo.hash)) row.photos.push(photo)
      row.value.pinixMap = { hash: photo.hash, nodes: [] }
    },
    photo ? new Map([[photo.hash, blob]]) : undefined,
  )
}

const coordinate = (n) => Number.isFinite(n) && n >= 0 && n <= 100
const point = (p) => coordinate(p.x) && coordinate(p.y)
export function checkPrivateMap({ pinixMap: map }, photos) {
  if (!map) return
  if (!photos.some((p) => p.hash === map.hash)) throw Error('备份中缺少私人地图的底图。')
  if (
    !Array.isArray(map.nodes) ||
    map.nodes.some((n) => !n?.entryId || !point(n)) ||
    new Set(map.nodes.map((n) => n.entryId)).size !== map.nodes.length
  )
    throw Error('私人地图的地点坐标无效。')
}

export function setPrivatePin({ target }, entryId, position) {
  return library.editWorld(target, ({ row }) => {
    const map = row.value.pinixMap
    if (!map || !row.value.entries.some((e) => e.id === entryId && e.type === 'location'))
      throw Error('地点或地图已变动，请重新打开。')
    map.nodes = map.nodes.filter((p) => p.entryId !== entryId)
    if (position) {
      if (!point(position)) throw Error('请在底图内选择位置。')
      map.nodes.push({ entryId, x: position.x, y: position.y })
    }
  })
}
