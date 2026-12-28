import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import process from 'node:process'

const dist = resolve(
  import.meta.dirname,
  process.argv.includes('--mobile') ? '../../out/mobile' : '../../dist',
)
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json')))
const startup = new Set()
function collect(key, files) {
  const entry = manifest[key]
  if (files.has(entry.file)) return
  files.add(entry.file)
  for (const child of entry.imports || []) collect(child, files)
}
collect('index.html', startup)

const features = [
  'Reader',
  'DeviceReader',
  'BookWorld',
  'StudyPanel',
  'ReadingMoments',
  'World',
  'RelationGraph',
  'Manuscript',
  'Submission',
  'Atlas',
  'ComicDesk',
  'ProviderEditor',
]
const deferred = new Set()
for (const name of features) {
  const chunk = Object.values(manifest).find((item) => item.name === name && item.isDynamicEntry)
  if (!chunk || startup.has(chunk.file) || deferred.has(chunk.file)) {
    throw new Error(`Expected an independent lazy entry for ${name}`)
  }
  deferred.add(chunk.file)
}

const sizes = new Map()
function report(label, files, limit) {
  let size = 0, compressed = 0
  for (const file of files) {
    if (!sizes.has(file)) {
      const js = readFileSync(join(dist, file))
      sizes.set(file, { raw: js.length, gzip: gzipSync(js, { level: 6 }).length })
    }
    const { raw, gzip } = sizes.get(file)
    size += raw
    compressed += gzip
  }
  const budget = limit ? ` / ${limit} B` : ''
  process.stdout.write(`${label}: ${size} B${budget} (gzip-6 ${compressed} B)\n`)
  if (limit && size > limit) process.exitCode = 1
}

// Keep counting the complete product even as routes move out of the initial graph.
const all = readdirSync(join(dist, 'assets'), { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => join('assets', name))
report('Mobile initial JS', startup, 240_000)
// Cumulative static dependencies at each step. This is independent of the
// service worker's background cache, which includes every lazy page.
const path = new Set(startup)
for (const name of ['DeviceReader', 'BookWorld', 'Atlas', 'RelationGraph', 'StudyPanel']) {
  const key = Object.keys(manifest).find((k) => manifest[k].name === name && manifest[k].isDynamicEntry)
  if (['BookWorld', 'StudyPanel'].includes(name) && path.has(manifest[key].file))
    throw Error(`${name} was pulled into the previous reading step`)
  collect(key, path)
  report('Reading through ' + name, path)
}
report('Community JS including lazy pages', all, 1_450_000)
process.stdout.write(`Deferred: ${features.join(', ')}\n`)
