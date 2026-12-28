import url from 'virtual:pinix-editions'
import { createSampler } from '../../../../community/sampleProjection.mjs'

export async function editionData() {
  const data = await fetch(url)
  if (!data.ok) throw Error('离线样章未下载完整。')
  const json = new Response(data.body.pipeThrough(new DecompressionStream('gzip')))
  return json.json()
}

let samples
export async function offlineEditions() {
  if (!samples) samples = createSampler(await editionData())
  return samples
}
