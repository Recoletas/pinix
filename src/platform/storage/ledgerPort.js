// Core runs its ledger operations inside the manuscript owner's transaction.
// Keep the query surface here limited to Core's keyed reads and bounded ranges.
function selection(index, range, accept, limit) {
  async function rows(direction, max) {
    if (!accept && direction === 'next') return index.getAll(range, max)
    const found = []
    let cursor = await index.openCursor(range, direction)
    while (cursor) {
      if (!accept || accept(cursor.value)) found.push(cursor.value)
      if (found.length === max) break
      cursor = await cursor.continue()
    }
    return found
  }
  return {
    filter: (fn) => selection(index, range, fn, limit),
    limit: (count) => selection(index, range, accept, count),
    toArray: () => rows('next', limit),
    first: async () => (await rows('next', 1))[0],
    last: async () => (await rows('prev', 1))[0],
  }
}

function ledgerStore(store) {
  return {
    get: (key) => store.get(key),
    add: (row) => store.add(row),
    put: (row) => store.put(row),
    bulkGet: (ids) => Promise.all(ids.map((id) => store.get(id))),
    async update(id, changes) {
      const row = await store.get(id)
      if (!row) return 0
      await store.put({ ...row, ...changes })
      return 1
    },
    where(field) {
      const index = store.index(field)
      return {
        equals: (key) => selection(index, IDBKeyRange.only(key)),
        between: (a, b, left = true, right = false) => selection(index, IDBKeyRange.bound(a, b, !left, !right)),
      }
    },
  }
}

export function ledgerPort(tx) {
  const table = (name) => ledgerStore(tx.objectStore(name))
  return {
    tx,
    table,
    transaction(mode, stores, run) {
      if (mode === 'rw' && tx.mode !== 'readwrite') throw Error('账本事务不可写。')
      for (const name of stores) tx.objectStore(name)
      return run({ table })
    },
    factVersions: table('factVersions'),
    knowledgeEvents: table('knowledgeEvents'),
    evidenceSnapshots: table('evidenceSnapshots'),
  }
}
