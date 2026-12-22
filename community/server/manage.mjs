import { table } from 'node:console'
import { pool, migrate, check } from './database.mjs'
const [action, id] = process.argv.slice(2)
try {
  await migrate()
  if (action === 'list') {
    table((await pool.query('SELECT id,name,moderator FROM readers WHERE NOT sample ORDER BY created_at')).rows)
  } else if (['promote', 'demote'].includes(action) && id) {
    const result = await pool.query(
      'UPDATE readers SET moderator=$1 WHERE id=$2 AND NOT sample RETURNING name,moderator',
      [action === 'promote', id],
    )
    check(result.rowCount, '找不到用户')
    table(result.rows)
  } else throw Error('使用 list、promote <用户 ID> 或 demote <用户 ID>。')
} finally {
  await pool.end()
}
