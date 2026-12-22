import { readImageBinaryDimensions } from '../media/browserMediaBinaryStore'
import { fileFingerprint } from '../storage/backupHash'

// A copy in a note or world card is only a reference to the original.
export function photoReference(photo) {
  const reference = { ...photo }
  delete reference.placements
  return reference
}

export async function preparePhoto(blob) {
  if (!/^image\/(jpeg|png|webp|avif|gif)$/i.test(blob.type))
    throw Error('请选择照片或 PNG、WebP、AVIF、GIF 图片。')
  const { width, height } = await readImageBinaryDimensions(blob)
  if (!width || !height) throw Error('无法打开这张图，请重新选择。')
  const hash = await fileFingerprint(blob)
  return { id: crypto.randomUUID(), hash, type: blob.type, size: blob.size, width, height }
}

export async function checkedPhoto(blob, photo) {
  if (!blob || blob.size !== photo.size || (await fileFingerprint(blob)) !== photo.hash) {
    throw Error('参考图原件缺失或已损坏，请重新选择完整备份。')
  }
  return blob
}
