import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'

const dist = resolve(
  import.meta.dirname,
  process.argv.includes('--mobile') ? '../../out/mobile' : '../../dist',
)
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json')))
const startup = new Set()
function collect(key) {
  const entry = manifest[key]
  if (startup.has(entry.file)) return
  startup.add(entry.file)
  for (const child of entry.imports || []) collect(child)
}
collect('index.html')

const features = [
  'Reader',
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

function budget(label, files, limit) {
  const size = [...files].reduce((total, file) => total + statSync(join(dist, file)).size, 0)
  console.log(`${label}: ${size} B / ${limit} B`)
  if (size > limit) process.exitCode = 1
}

// Keep counting the complete product even as routes move out of the initial graph.
const all = readdirSync(join(dist, 'assets'), { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => join('assets', name))
budget('Mobile initial JS', startup, 240_000)
budget('Community JS including lazy pages', all, 1_450_000)
console.log('Deferred:', features.join(', '))
