// The guided build is served only on loopback. It never runs a seed or touches a database.
import { log, error } from 'node:console'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build, preview } from 'vite'

const flags = new Set(process.argv.slice(2))
const classroom = flags.has('--classroom')
const service = flags.has('--community') ? 'http://127.0.0.1:5182' : ''
const host = '127.0.0.1'
const port = service ? 5191 : classroom ? 5198 : 5196
const origin = 'http://' + host + ':' + port
const outDir = resolve('out', 'tour-' + port)
const directory = resolve('tmp/classroom')
let novel = false

if (classroom) {
  const file = resolve(directory, 'editions.json')
  if (!existsSync(file)) {
    error('本机没有课堂选书。请用 npm run demo 打开仓库自带的样例。')
    process.exit(1)
  }
  novel = JSON.parse(readFileSync(file, 'utf8')).some(
    (work) => work.id === 'folio-lotm' && work.chapters?.length === 20,
  )
  process.env.PINIX_CLASSROOM_DIR = directory
} else {
  delete process.env.PINIX_CLASSROOM_DIR
}

// Use the existing development origin and the app's per-tab session for optional
// registration. No credentials, proxy, or community connection in a plain demo.
process.env.VITE_PINAX_API_ORIGIN = service
process.env.VITE_PINAX_ALLOW_CLEARTEXT = 'true'
if (service) {
  const health = await fetch(service + '/api/community/health', {
    headers: { Origin: origin },
    redirect: 'error',
    signal: AbortSignal.timeout(2500),
  }).catch(() => null)
  if (!health?.ok || health.headers.get('access-control-allow-origin') !== origin)
    log('本机社区未连接。演示会使用离线样例，注册与发布暂不可用。')
}
log('正在准备 Pinix 手机演示…')
await build({
  mode: 'demo',
  build: { outDir, minify: 'esbuild', rollupOptions: { input: ['index.html', 'phone.html', 'demo.html'] } },
  define: { 'import.meta.env.DEMO_NOVEL': JSON.stringify(novel) },
  logLevel: 'error',
  plugins: [
    {
      name: 'pinix-guided-entry',
      transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
          if (ctx.path === '/index.html') return html.replace('/src/community/shell/main.js', '/demo/client.js')
        },
      },
    },
  ],
})
await preview({ configFile: false, build: { outDir }, preview: { host, port, strictPort: true, cors: false } })
log('Pinix 交互演示    ' + origin + '/demo.html\n按 Ctrl+C 关闭')
