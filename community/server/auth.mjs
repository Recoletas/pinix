import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { pool, auth, env, one, check, transaction, publicText } from './database.mjs'

const credentials = z.object({ email: z.email().max(250), password: z.string().min(8).max(120) })
const register = credentials.extend({
  name: z
    .string()
    .trim()
    .normalize('NFKC')
    .min(1)
    .max(30)
    .regex(/^[\p{L}\p{N}_.·-]+$/u),
  invite: z.string().optional(),
})
const limit = rateLimit({
  windowMs: 60000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: '登录过于频繁，请稍后再试。' },
})
// Explicit browser requests use the same-origin, HttpOnly Better Auth cookie.
// Native, desktop and script clients supply bearer tokens and never inherit a browser's account.
function headers(req) {
  if (req.get('X-Pinix-Browser')) return new Headers({ cookie: req.get('cookie') || '' })
  return new Headers({ Authorization: req.get('Authorization') || '' })
}
function setAuthCookie(res, headers) {
  const cookies = headers.getSetCookie()
  if (cookies.length) res.set('Set-Cookie', cookies)
}
function guest(req) {
  const id = req.get('X-Pinix-Guest')
  return z.uuid().safeParse(id).success ? 'guest:' + id : null
}
export async function identify(req, res, next) {
  const browser = req.get('X-Pinix-Browser')
  const session =
    req.get('Authorization') || (browser && req.get('cookie'))
      ? await auth.api.getSession({ headers: headers(req) })
      : null
  check(!req.get('Authorization') || session, '登录已失效，请重新登录', 401)
  const user =
    session &&
    (await one(pool, 'SELECT id,name,moderator,muted,preferences FROM readers WHERE id=$1', [
      session.user.id,
    ]))
  check(!session || user, '账号不可用', 401)
  // An old tab must never autosave or publish under another tab's newly signed-in identity.
  if (browser && req.path !== '/home') {
    check(browser === (user?.id || 'guest'), '当前登录账号已改变，请核对后重试。', 401)
  }
  req.user = user
  req.viewer = user?.id || guest(req)
  const temp = req.get('X-Pinix-Temporary')
  if (temp) {
    req.viewer = 'temp:' + z.uuid().parse(temp)
    req.temporary = true
  }
  next()
}
export function login(req) {
  check(req.user, '请登录后再参与', 401)
  return req.user
}
export function participant(req) {
  const user = login(req)
  check(!user.muted, '账号已禁言，可在消息中心申诉。', 403)
  return user
}
export function accountRoutes(router) {
  router.post(['/join', '/login'], limit, async (req, res) => {
    const create = req.path === '/join'
    const body = (create ? register : credentials).parse(req.body)
    if (create) {
      check(!env.PINIX_INVITE_CODE || body.invite === env.PINIX_INVITE_CODE, '邀请码无效。', 403)
      publicText(body.name)
    }
    // Reserve the public handle before creating the Better Auth account.
    const result = await transaction(async (db) => {
      if (create) {
        await db.query('SELECT pg_advisory_xact_lock(hashtext(lower($1)))', [body.name])
        check(
          !(await one(db, 'SELECT 1 FROM readers WHERE lower(name)=lower($1)', [body.name])),
          '这个昵称已被使用。',
          409,
        )
      }
      let authenticated
      try {
        const info = { email: body.email, password: body.password }
        authenticated = create
          ? await auth.api.signUpEmail({ body: { ...info, name: body.name }, returnHeaders: true })
          : await auth.api.signInEmail({ body: info, returnHeaders: true })
      } catch (e) {
        if (e.statusCode >= 400 && e.statusCode < 500)
          check(false, create ? '这个邮箱无法注册，请尝试登录。' : '邮箱或密码不正确。', 400)
        throw e
      }
      const account = authenticated.response
      check(account?.token && account.user, '登录未完成。', 401)
      const id = account.user.id
      await db.query('INSERT INTO readers(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING', [
        id,
        account.user.name,
      ])
      if (!req.get('X-Pinix-Temporary') && guest(req)) {
        await db.query(
          'WITH moved AS (DELETE FROM progress WHERE viewer=$1 RETURNING edition,chapter,viewed_at) INSERT INTO progress(viewer,edition,chapter,viewed_at) SELECT $2,edition,chapter,viewed_at FROM moved ON CONFLICT DO NOTHING',
          [guest(req), id],
        )
        await db.query(
          `WITH moved AS (DELETE FROM reading_positions WHERE viewer=$1 RETURNING *)
           INSERT INTO reading_positions(viewer,work_id,edition,chapter,paragraph,placement,ratio,updated_at)
           SELECT $2,work_id,edition,chapter,paragraph,placement,ratio,updated_at FROM moved
           ON CONFLICT(viewer,work_id) DO UPDATE SET edition=excluded.edition,chapter=excluded.chapter,
           paragraph=excluded.paragraph,placement=excluded.placement,ratio=excluded.ratio,updated_at=excluded.updated_at
           WHERE reading_positions.updated_at < excluded.updated_at`,
          [guest(req), id],
        )
      }
      return authenticated
    })
    if (req.get('X-Pinix-Browser')) {
      setAuthCookie(res, result.headers)
      res.json({ ok: true })
    } else res.json({ token: result.response.token })
  })
  router.post('/logout', identify, async (req, res) => {
    const temp = req.get('X-Pinix-Temporary')
    if (temp) {
      const viewer = 'temp:' + z.uuid().parse(temp)
      await pool.query('DELETE FROM progress WHERE viewer=$1', [viewer])
      await pool.query('DELETE FROM reading_positions WHERE viewer=$1', [viewer])
    }
    const result = await auth.api.signOut({ headers: headers(req), returnHeaders: true })
    if (req.get('X-Pinix-Browser')) setAuthCookie(res, result.headers)
    res.json({ ok: true })
  })
}
