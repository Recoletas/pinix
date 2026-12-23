import { log, error as logError } from 'node:console'
import { adoptionRoutes } from './adoption.mjs'
import { writingRoutes } from './writing.mjs'
import { privateRoutes, startPrivateExpiry } from './privateRelay.mjs'
import { exchangeRoutes } from './exchange.mjs'
import { socialRoutes } from './social.mjs'
import { governanceRoutes } from './governance.mjs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { ZodError } from 'zod'
import { migrate, pool, env } from './database.mjs'
import { accountRoutes, identify } from './auth.mjs'
import { readingRoutes } from './reading.mjs'
import { fileRoutes } from './media.mjs'
import { publish } from './publish.mjs'

const app = express()
app.disable('x-powered-by')
const origins = [
  env.COMMUNITY_ORIGIN,
  ...(env.PINIX_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
]
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'", 'https:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        upgradeInsecureRequests: null,
      },
    },
  }),
)
const router = express.Router()
router.use(cors({ origin: origins, methods: ['GET', 'POST', 'OPTIONS'] }))
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.get('origin') && !origins.includes(req.get('origin')))
    return res.status(403).json({ error: '请从允许的站点访问社区。' })
  next()
})
router.use(
  rateLimit({
    windowMs: 60000,
    limit: 480,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '请求过于频繁。' },
  }),
)
router.get('/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({
    ok: true,
    inviteRequired: Boolean(env.PINIX_INVITE_CODE),
    capabilities: [
      'fandoms',
      'reader-anchors',
      'creator-studio',
      'private-relay',
      'scene-sketch',
      'writing-assistant',
      'assistant-models',
      'relay-pictures',
    ],
  })
})
router.use(express.json({ limit: '8mb' }))
accountRoutes(router)
router.use(identify)
router.use(
  rateLimit({
    windowMs: 60000,
    limit: 70,
    keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
    skip: (req) => req.method === 'GET',
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '操作频繁，请稍后再试。' },
  }),
)
readingRoutes(router)
socialRoutes(router)
governanceRoutes(router)
fileRoutes(router)
writingRoutes(router)
privateRoutes(router)
adoptionRoutes(router)
exchangeRoutes(router)
router.post('/publish', async (req, res) => res.json(await publish(req)))
router.use((_req, res) => res.status(404).json({ error: '没有这个操作' }))
app.use('/api/community', router)
app.use(
  express.static(fileURLToPath(new URL('../../dist/', import.meta.url)), { dotfiles: 'deny', maxAge: 0 }),
)
app.use((error, req, res, _next) => {
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    const field = issue.path.join('.')
    return res
      .status(422)
      .json({ error: field ? '请检查填写内容（' + field + '）' : '请检查内容格式和公开字段。' })
  }
  if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message })
  if (error.type === 'entity.too.large') return res.status(413).json({ error: '文件或正文超过 8 MB。' })
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: '请检查提交格式。' })
  if (error.code === '23505') return res.status(409).json({ error: '记录已存在，请刷新后重试。' })
  logError(
    req.method,
    req.path.split('/').slice(0, 4).join('/'),
    error.code || error.name,
    error.stack?.split('\n').slice(1, 3),
  )
  res.status(500).json({ error: '社区服务未能完成请求。' })
})
await migrate()
await startPrivateExpiry()
export const server = app.listen(Number(env.PORT || 5182), env.PINIX_HOST || '127.0.0.1', () =>
  log('Pinix community', env.COMMUNITY_ORIGIN),
)
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => pool.end()))
