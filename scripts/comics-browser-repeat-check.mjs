// Repeated isolated browser evidence; this is not an Android emulator test.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const rounds = Number(process.env.COMIC_TEST_ROUNDS || 3)
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10) throw new Error('COMIC_TEST_ROUNDS must be between 1 and 10')
const outputRoot = path.resolve(process.env.OUT_DIR || 'tmp/comics-browser-repeat')
const channel = process.env.PLAYWRIGHT_CHANNEL
const originalLaunch = chromium.launch.bind(chromium)
chromium.launch = options => originalLaunch({ ...options, ...(channel ? { channel } : {}) })
const results = []
for (let round = 1; round <= rounds; round += 1) {
  const output = path.join(outputRoot, `round-${round}`)
  process.env.OUT_DIR = output
  console.log(`Browser isolation round ${round}/${rounds}`)
  await import(`./comics-nightly-check.mjs?repeat=${round}`)
  const report = JSON.parse(fs.readFileSync(path.join(output, 'gate-results.json'), 'utf8'))
  results.push({ round, summary: report.summary, passed: report.results.filter(item => item.pass).length, total: report.results.length })
}
const summary = {
  evidence: 'isolated desktop Chrome with mobile viewports; deterministic provider fixtures',
  androidEmulator: false,
  realProvider: false,
  rounds: results,
  passed: results.reduce((sum, item) => sum + item.passed, 0),
  total: results.reduce((sum, item) => sum + item.total, 0)
}
fs.writeFileSync(path.join(outputRoot, 'repeat-results.json'), JSON.stringify(summary, null, 2))
console.log(`Browser repeated check: ${summary.passed}/${summary.total} across ${rounds} isolated rounds`)
