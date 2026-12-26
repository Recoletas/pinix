import { isNativePlatform } from '../../../platform/runtime'

// Keep native picker access local to the selection. Upload and preview the same bytes.
export async function pickedImage(file) {
  if (!isNativePlatform()) return file
  try {
    return new Blob([await file.arrayBuffer()], { type: file.type })
  } catch (cause) {
    throw Error('无法读取相册里的这张图，请重新选择。', { cause })
  }
}
