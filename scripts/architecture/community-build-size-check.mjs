import { readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

const assets = resolve(import.meta.dirname, '../../dist/assets')
const chunks = readdirSync(assets).filter((name) => name.endsWith('.js'))
for (const entry of ['index', 'Write', 'Atlas']) {
  if (!chunks.some((name) => name.startsWith(entry + '-'))) throw new Error('Missing community chunk ' + entry)
}
const bytes = chunks.reduce((total, name) => total + statSync(resolve(assets, name)).size, 0)
const limit = 1_450_000
console.log('Community JS including lazy pages', bytes, 'bytes, limit', limit)
if (bytes > limit) process.exitCode = 1
