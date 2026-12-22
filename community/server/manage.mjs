import { table } from 'node:console'
import { pool, migrate, check } from './database.mjs'
import { changeAlias, publicPeople } from './manageEntities.mjs'
const [action, id, target] = process.argv.slice(2)
try {
  await migrate()
  if (action === 'people') table(await publicPeople(pool))
  else if (['alias', 'merge', 'split'].includes(action)) await changeAlias(action, id, target)
  else if (action === 'list') {
    table(
      (await pool.query('SELECT id,name,moderator FROM readers WHERE NOT sample ORDER BY created_at')).rows,
    )
  } else if (['promote', 'demote'].includes(action) && id) {
    const result = await pool.query(
      'UPDATE readers SET moderator=$1 WHERE id=$2 AND NOT sample RETURNING name,moderator',
      [action === 'promote', id],
    )
    check(result.rowCount, '找不到用户')
    table(result.rows)
  } else
    throw Error(
      '使用 list、promote/demote <用户 ID>、people、alias <主名 ID> <别名>、merge <别名 ID> <主名 ID> 或 split <别名 ID>。',
    )
} finally {
  await pool.end()
}
