import { check, rows, transaction } from './database.mjs'
import { bindings } from '../discovery.mjs'
import { entityIndex, subscriptionTargets } from './discovery.mjs'

export function publicPeople(db) {
  return rows(
    db,
    `SELECT p.id,p.name,COALESCE(f.name,p.world) AS scope,c.name AS alias_of
    FROM public_entities p LEFT JOIN fandom_names f ON p.fandom=f.identity
    LEFT JOIN public_entities c ON c.id=p.canonical WHERE p.kind='person' ORDER BY scope,p.name`,
  )
}

// Operator-only. A spelling can be split again because the edition keeps its
// originally selected person. Never merge two distinct roles in a single cast.
export async function changeAlias(action, id, target) {
  return transaction(async (db) => {
    await db.query('LOCK TABLE public_entities IN SHARE ROW EXCLUSIVE MODE')
    const people = await rows(db, "SELECT * FROM public_entities WHERE kind='person' AND id=ANY($1)", [
      [id, target],
    ])
    const source = people.find((e) => e.id === id)
    const destination = people.find((e) => e.id === target)
    check(source, '找不到这个人物。')
    if (action === 'alias') {
      check(
        !source.canonical &&
          typeof target === 'string' &&
          target.trim().length <= 60 &&
          /[\p{L}\p{N}]/u.test(target),
        '请选择主名并输入别名。',
      )
      const circle =
        source.fandom &&
        (await rows(db, 'SELECT name FROM fandom_names WHERE identity=$1', [source.fandom]))[0].name
      const [e] = bindings({ people: [{ name: target.trim(), fandom: circle }] }, source.world)
      await db.query(
        "INSERT INTO public_entities(id,kind,name,fandom,world,canonical) VALUES($1,'person',$2,$3,$4,$5)",
        [e.id, e.name, source.fandom, source.world, id],
      )
      return
    }
    if (action === 'split') {
      check(source.canonical, '这个人物没有合并记录。')
      await db.query('UPDATE public_entities SET canonical=NULL WHERE id=$1', [id])
      return
    }
    check(
      action === 'merge' &&
        destination &&
        !source.canonical &&
        !destination.canonical &&
        id !== target &&
        source.world === destination.world &&
        source.fandom === destination.fandom,
      '只能合并同一作品或同一圈子下的两个主名。',
    )
    const redirects = new Map([[id, target]])
    for (const entries of (await entityIndex(db)).values()) {
      if (!entries.some((e) => e.id === id)) continue
      const before = subscriptionTargets(entries)
      const after = subscriptionTargets(entries.map((e) => (e.id === id ? destination : e)))
      check(
        new Set(after.map((e) => e.id)).size === entries.length,
        '有作品同时用了这两个人物，需先由作者核对。',
      )
      before.forEach((e, i) => {
        if (e.id !== after[i].id) redirects.set(e.id, after[i].id)
      })
    }
    await db.query('UPDATE public_entities SET canonical=$1 WHERE id=$2 OR canonical=$2', [target, id])
    for (const [was, now] of redirects) {
      await db.query(
        `WITH moved AS (DELETE FROM relations WHERE kind='entity' AND target=$1 RETURNING *)
        INSERT INTO relations(owner,verb,kind,target,created_at) SELECT owner,verb,kind,$2,created_at FROM moved
        ON CONFLICT DO NOTHING`,
        [was, now],
      )
      await db.query(
        `DELETE FROM relations f USING relations b WHERE f.owner=b.owner AND f.kind='entity' AND b.kind=f.kind
        AND f.target=$1 AND b.target=$1 AND f.verb='follow' AND b.verb='block'`,
        [now],
      )
    }
  })
}
