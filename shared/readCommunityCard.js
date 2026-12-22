import extract from 'png-chunks-extract'
import text from 'png-chunk-text'
import { importTavern } from '@pinax/core/contracts/communityTavern'

function embeddedCard(bytes) {
  // Check record lengths before handing untrusted chunks to the PNG decoder.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let i = 8; i < bytes.byteLength;) {
    const size = view.getUint32(i)
    i += size + 12
    if (i > bytes.byteLength) throw Error('PNG 数据损坏。')
  }
  const labels = extract(bytes)
    .filter((c) => c.name === 'tEXt')
    .map((c) => text.decode(c.data))
  const entry = labels.find((c) => c.keyword === 'ccv3') || labels.find((c) => c.keyword === 'chara')
  if (!entry) throw Error('图片里没有角色卡数据。')
  const binary = Uint8Array.from(atob(entry.text), (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true }).decode(binary)
}
export async function readCommunityCard(file) {
  if (file.size > 8 * 1024 * 1024) throw Error('文件过大，请选择 8 MB 以内的文档。')
  const source = file.name.toLowerCase().endsWith('.png')
    ? embeddedCard(new Uint8Array(await file.arrayBuffer()))
    : await file.text()
  const parsed = importTavern(JSON.parse(source))
  if (parsed.objects.length > 1000) throw Error('每次最多可导入 1000 个条目。')
  return parsed
}
