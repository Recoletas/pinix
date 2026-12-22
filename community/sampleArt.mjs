// These are the only pictures distributed with the public offline sampler.
export const sampleArt = {
  cover: 'winter.webp',
  map: 'winter-map.webp',
  market: 'winter-market.webp',
  mending: 'three-coins.webp',
  horse: 'horse-rain.webp',
}
const bundled = new Set(Object.values(sampleArt))
export const isSampleArt = (id) => bundled.has(id)
