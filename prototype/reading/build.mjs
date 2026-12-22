// An isolated, portable issue. No community boot, proxy or service worker.
import { Buffer } from 'node:buffer'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import vue from '@vitejs/plugin-vue'

const root = fileURLToPath(new URL('.', import.meta.url))
const outDir = fileURLToPath(new URL('../../out/reading/', import.meta.url))
const [{ output }] = await build({
  configFile: false,
  root,
  publicDir: false,
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: root + 'main.js', name: 'PinixReading', formats: ['iife'] },
  },
})
const script = output.find((item) => item.isEntry).code
const styles = output.find((item) => item.fileName.endsWith('.css')).source
const notices = await Promise.all(
  [
    'src/assets/fonts/OFL.txt',
    'public/third-party/NotoSansCJKsc-OFL.txt',
    ...['vue', 'vue-router', 'vant', 'lucide-vue-next'].map((pkg) => 'node_modules/' + pkg + '/LICENSE'),
  ].map(async (name) => name + '\n' + (await readFile(root + '../../' + name, 'utf8'))),
)
// In library mode Vite embeds imported images and fonts as data URLs.
const issue = `<!DOCTYPE html>
<html lang="zh-CN" class="theme-legacy theme-light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="data:,">
<title>Pinix · 夜读</title>
<style>${styles}</style>
</head>
<body><div id="app"></div>
<script type="text/plain" id="third-party-notices">${notices.join('\n\n')}</script>
<script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
await mkdir(outDir, { recursive: true })
await writeFile(outDir + 'index.html', issue)
process.stdout.write(`Pinix · ${outDir}index.html (${(Buffer.byteLength(issue) / 1048576).toFixed(2)} MiB)\n`)
if (process.argv.includes('--preview')) {
  const server = await preview({
    configFile: false,
    root,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 5183, strictPort: true },
  })
  server.printUrls()
}
