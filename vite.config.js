import { defineConfig } from 'vite'
import { gzipSync } from 'node:zlib'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve } from 'path'
import { existsSync, readFileSync } from 'node:fs'
import { resolveBuildInfo } from './scripts/lib/resolve-build-info.mjs'
import { sharePageText } from './scripts/lib/share-page-text.mjs'

// 仅 dev server 代理读取，不进入前端构建；多工作树各自指向本树后端，默认连接 Pinix 5182。
function resolveDevBackendOrigin(raw) {
  const origin = String(raw || '')
    .trim()
    .replace(/\/+$/, '')
  if (!origin) return 'http://127.0.0.1:5182'
  if (/^wss?:\/\//.test(origin)) return origin
  if (/^https?:\/\//.test(origin)) return origin
  return `http://${origin}`
}

const devBackendOrigin = resolveDevBackendOrigin(process.env.PINAX_DEV_BACKEND_ORIGIN)

// 白名单构建身份：版本/短commit/channel/dirty；无 .git 时 commit 为 unknown。
const pkgInfo = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'))
const nativeConfig = JSON.parse(readFileSync(resolve(__dirname, 'capacitor.config.json'), 'utf8'))
function readingJackets(folder) {
  if (!folder) return
  const file = resolve(folder, 'jackets.json')
  if (!existsSync(file)) return
  const jackets = JSON.parse(readFileSync(file, 'utf8'))
  return {
    name: 'reading-jackets',
    buildStart() {
      for (const { image } of jackets) {
        if (!/^shelf-\d+\.(png|jpg)$/.test(image)) throw Error('书封名称无效')
        this.emitFile({ type: 'asset', fileName: image, source: readFileSync(resolve(folder, image)) })
      }
    },
    transformIndexHtml(_, ctx) {
      if (ctx.path !== '/index.html') return
      return [{
        tag: 'script', attrs: { type: 'application/json', id: 'reading-jackets' },
        children: JSON.stringify(jackets).replaceAll('<', '\\u003c'),
      }]
    },
  }
}

const buildInfo = resolveBuildInfo({ version: pkgInfo.version, root: __dirname })

export default defineConfig(({ mode, command }) => ({
  base: mode === 'mobile' || mode === 'ime-probe' ? './' : '/',
  optimizeDeps: {
    // The ledger journeys import services from Playwright after the welcome screen has mounted.
    entries: mode === 'authoring-smoke'
      ? ['src/main.js', 'src/services/memory/ledger/{ledgerProjection,knowledgeLedger}.js']
      : ['src/community/shell/main.js'],
  },
  cacheDir: mode === 'authoring-smoke' ? 'node_modules/.vite-authoring' : 'node_modules/.vite',
  plugins: [
    command === 'build' && readingJackets(process.env.PINIX_CLASSROOM_DIR),
    (mode === 'production' || mode === 'mobile') && sharePageText(),
    // Small mobile templates cost more as hoisted nodes and cached one-off
    // handlers. Keep patch flags and the desktop/probe builds unchanged.
    vue(mode === 'production' || mode === 'mobile'
      ? { template: { compilerOptions: { hoistStatic: false, cacheHandlers: false } } }
      : {}),
    // Text, artwork placements and entity bindings are data. Compile them once
    // for offline reading instead of shipping the seed builders to each phone.
    {
      name: 'pinix-offline-editions',
      resolveId(id) {
        if (id === 'virtual:pinix-editions') return '\0' + id
      },
      async load(id) {
        if (id !== '\0virtual:pinix-editions') return
        const { editions } = await import('./community/sampler.mjs')
        // An explicit local build may add a classroom set. Never search user
        // directories or read the live community database during a normal build.
        const folder = command === 'build' && process.env.PINIX_CLASSROOM_DIR
        const extra = folder ? JSON.parse(readFileSync(resolve(folder, 'editions.json'), 'utf8')) : []
        const pictures = new Set(extra.flatMap(w => [w.cover, ...w.images.map(p => p.id)]))
        for (const fileName of pictures) {
          if (!fileName) continue
          if (!/^folio-[0-9a-f-]{36}\.webp$/.test(fileName)) throw Error('选读图片名称无效')
          this.emitFile({ type: 'asset', fileName, source: readFileSync(resolve(folder, fileName)) })
        }
        const source = gzipSync(JSON.stringify([...extra, ...editions]), { level: 9 })
        if (command === 'serve') return 'export default "data:application/octet-stream;base64,' + source.toString('base64') + '"'
        const ref = this.emitFile({ type: 'asset', name: 'editions.bin', source })
        return 'export default import.meta.ROLLUP_FILE_URL_' + ref
      },
    },
    mode === 'authoring-smoke' && {
      name: 'authoring-smoke',
      apply: 'serve',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace('/src/community/shell/main.js', '/src/main.js'),
      },
    },
    mode === 'ime-probe' && {
      name: 'android-ime-comparison',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace('/src/community/shell/main.js', '/scripts/ime-probe/main.js'),
      },
    },
    mode !== 'mobile' && mode !== 'ime-probe' && mode !== 'demo' &&
      VitePWA({
        injectRegister: false,
        manifest: false,
        workbox: {
          globPatterns: [
            'index.html', 'phone.html', 'assets/**/*.{js,css,woff2,svg,bin}', '*.webp', '*.webmanifest', '*icon*.png',
            ...(process.env.PINIX_CLASSROOM_DIR ? ['shelf-*.{png,jpg}'] : []),
          ],
          navigateFallbackDenylist: [/^\/api(?:\/|$)/, /^\/phone\.html$/],
          // Switch the offline shell after its assets are ready. Never reload an open draft.
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
        },
      }),
  ],
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
    // The community entry and its Vant controls only use the Composition API.
    ...(mode !== 'authoring-smoke' && mode !== 'ime-probe' && { __VUE_OPTIONS_API__: false }),
  },
  resolve: {
    dedupe: ['@pinax/core'],
    alias: [
      ...(mode === 'mobile' ? [{
        find: /^@capacitor\/filesystem$/,
        replacement: resolve(__dirname, 'src/platform/files/androidFilesystem.js'),
      }] : []),
      // Use Dexie's ES module on modern WebViews, avoiding the ES5 CommonJS wrapper.
      ...(mode !== 'authoring-smoke' ? [{ find: 'dexie', replacement: 'dexie/dist/modern/dexie.mjs' }] : []),
      { find: '@', replacement: resolve(__dirname, 'src') },
    ],
  },
  server: {
    port: 5191,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/tmp/**',
        '**/community/server/**',
        '**/community/scripts/**',
      ],
    },
    proxy: {
      '/api': {
        target: devBackendOrigin,
        changeOrigin: true,
      },
    },
  },
  build: {
    manifest: mode === 'production' || mode === 'mobile',
    // Keep the community shell and its lazy pages within the mobile JS budget.
    ...((mode === 'production' || mode === 'mobile') && { minify: 'terser', terserOptions: { maxWorkers: 3, ecma: 2020, module: true, compress: { passes: 3 } } }),
    // The mobile reader already uses matchAll and optional chaining in its runtime.
    target: mode === 'authoring-smoke' ? 'modules' : 'es2020',
    // The APK loads its stylesheet locally. The PWA pre-caches route modules
    // already. Keep the HTML preload graph and async CSS, without repeating
    // a dependency table for every lazy page and sheet.
    ...(mode === 'mobile' && { modulePreload: false, cssCodeSplit: false }),
    ...(mode === 'production' && {
      modulePreload: {
        resolveDependencies: (_, deps, { hostType }) =>
          hostType === 'html' ? deps : deps.filter((file) => file.endsWith('.css')),
      },
    }),
    outDir: mode === 'ime-probe' ? 'out/ime-probe/public' : mode === 'mobile' ? nativeConfig.webDir : 'dist',
    rollupOptions: {
      // The app calls plugins through their imported proxy only. Skip
      // unused built-ins (HTTP, cookies) and their browser implementations.
      ...(mode === 'mobile' && { treeshake: { manualPureFunctions: ['registerPlugin'] } }),
      // Capacitor plugin registration has no consumer in the standalone PWA.
      ...(mode === 'production' && {
        input: ['index.html', 'phone.html'],
        treeshake: { moduleSideEffects: (id) => !id.includes('/node_modules/@capacitor/') },
      }),
      output: {
        // A larger minimum merges the offline catalogue and model tools into
        // the homepage and TXT reader. Keep sharing tiny helpers only.
        ...((mode === 'production' || mode === 'mobile') && {
          experimentalMinChunkSize: 3000,
          // Vite preloads the web route graph. Do not repeat transitive imports
          // in every async entry. Feature names stay in the build manifest.
          hoistTransitiveImports: false,
          generatedCode: 'es2015',
          chunkFileNames: 'assets/[hash].js',
          assetFileNames: 'assets/[hash][extname]',
        }),
        manualChunks: {
          // Vue 核心
          'vue-vendor': ['vue', 'vue-router'],
          ...(mode === 'authoring-smoke' ? { icons: ['lucide-vue-next'], markdown: ['marked', 'dompurify'] } : {}),
        },
      },
    },
    // 提高 chunk 大小警告阈值
    chunkSizeWarningLimit: 600,
  },
  worker: {
    // 来源 adapter 含有 PDF/DOCX 的动态依赖，Worker 需要 ES module
    // 输出才能保留拆分 chunk；IIFE 会在 Rollup 代码分割时直接失败。
    format: 'es',
  },
}))
