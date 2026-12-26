// These are the only pictures distributed with the public offline sampler.
export const sampleArt = {
  tomorrow: 'tomorrow.webp',
  ascension: 'ascension.webp',
  table: 'table.webp',
  rivers: 'classic-snow.webp',
  heroes: 'classic-plum.webp',
  spring: 'classic-spring.webp',
  lo: 'classic-cricket.webp',
  passRoute: 'classic-pass-route.webp',
  valleyRoute: 'classic-valley-route.webp',
  cover: 'winter.webp',
  map: 'winter-map.webp',
  market: 'winter-market.webp',
  bells: 'winter-bells.webp',
  mending: 'three-coins.webp',
  horse: 'horse-rain.webp',
  marble:'green-marble.webp',
  window:'mending-window.webp',
}
const bundled = new Set(Object.values(sampleArt))
export const isSampleArt = (id) => bundled.has(id)

// The catalogue only contains chapter metadata. The printed captions and the
// sample prose use the same lines without loading a private manuscript.
export const winterBells = {
  corner: '刚拐过街角，怀里的钟响了一声。',
  again: '接着是第二声，第三声。',
  vendor: '“你迟到了，”他说。',
}
