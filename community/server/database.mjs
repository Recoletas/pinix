import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { betterAuth } from 'better-auth'
import { bearer } from 'better-auth/plugins'
import { getMigrations } from 'better-auth/db/migration'

export const env = process.env
if (
  !env.DATABASE_URL ||
  env.BETTER_AUTH_SECRET?.length < 32 ||
  !env.BETTER_AUTH_SECRET ||
  !env.COMMUNITY_ORIGIN
) {
  throw Error('请配置 DATABASE_URL、BETTER_AUTH_SECRET（至少 32 个字符）和 COMMUNITY_ORIGIN。')
}
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 12 })
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.COMMUNITY_ORIGIN,
  database: pool,
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 120 },
  plugins: [bearer()],
  advanced: {
    cookiePrefix: 'pinix-' + (new URL(env.COMMUNITY_ORIGIN).port || 'community'),
    defaultCookieAttributes: { path: '/api/community', sameSite: 'strict', httpOnly: true },
  },
  session: { expiresIn: 60 * 60 * 24 * 14 },
  telemetry: { enabled: false },
})
export async function transaction(run) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await run(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
export async function migrate() {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('pinix.migrations'))")
    const { runMigrations } = await getMigrations(auth.options)
    await runMigrations()
    await db.query('CREATE TABLE IF NOT EXISTS pinix_migrations (id text PRIMARY KEY)')
    for (const script of [
      '001-community.sql',
      '002-adoption.sql',
      '003-reading.sql',
      '004-pictures.sql',
      '005-visual.sql',
      '006-m8-continuity.sql',
      '007-reader-anchors.sql',
      '008-fandom-names.sql',
      '009-private-relay.sql',
      '010-discovery.sql',
      '011-private-visual.sql',
      '012-relay-pictures.sql',
      '013-topic-withdrawal.sql',
    ]) {
      if ((await db.query('SELECT 1 FROM pinix_migrations WHERE id=$1', [script])).rowCount) continue
      await db.query(await readFile(new URL(script, import.meta.url), 'utf8'))
      await db.query('INSERT INTO pinix_migrations VALUES($1)', [script])
    }
    await db.query("DELETE FROM progress WHERE viewer LIKE 'temp:%' AND viewed_at < now() - interval '1 day'")
    await db.query(
      "DELETE FROM reading_positions WHERE viewer LIKE 'temp:%' AND updated_at < now() - interval '1 day'",
    )
  })
}
export function check(ok, message = '内容不存在或尚未解锁', status = 404) {
  if (!ok) throw Object.assign(Error(message), { httpStatus: status })
}
export async function one(db, sql, values = []) {
  return (await db.query(sql, values)).rows[0]
}
export async function rows(db, sql, values = []) {
  return (await db.query(sql, values)).rows
}
export function publicText(value) {
  const normalized = JSON.stringify(value).normalize('NFKC').toLowerCase()
  const blocked = (env.PINIX_BLOCKED_TERMS || '加群刷单,代开发票,点击领取返现')
    .split(',')
    .map((w) => w.trim().normalize('NFKC').toLowerCase())
    .filter(Boolean)
  check(!blocked.some((word) => normalized.includes(word)), '公开内容含社区限制词，请调整后重试。', 422)
}
