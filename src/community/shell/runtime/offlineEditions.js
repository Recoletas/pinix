import url from 'virtual:pinix-editions'
import { createSampler } from '../../../../community/sampleProjection.mjs'

let samples
export async function offlineEditions() {
  if (samples) return samples
  const data = await fetch(url)
  if (!data.ok) throw Error('离线样章未下载完整。')
  const json = new Response(data.body.pipeThrough(new DecompressionStream('gzip')))
  samples = createSampler(await json.json())
  return samples
}
