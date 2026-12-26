import { openDB } from 'idb'
import { removeByIndex, transaction } from './deviceDatabase'
import {
  LEDGER_V4_TABLES,
  MEMORY_HISTORY_DB,
  LEDGER_TX_TABLES,
  MANUSCRIPT_EDITION_TABLES,
  KNOWLEDGE_SOURCE_TABLES,
  WORLD_MODEL_TABLES,
  EVENT_CONTEXT_TABLES,
  WORLD_FORK_TABLES,
} from '@pinax/core/memory/ledgerSchema'
import { encodeScopeKey, scopeIdText } from '@pinax/core/memory/ledger/ledgerContract'
import {
  importLedgerDomain,
  LEDGER_BACKUP_VERSION,
  validateLedgerDomain,
} from '@pinax/core/memory/ledger/ledgerBackup'

const schema = {
  ...LEDGER_V4_TABLES,
  ...WORLD_MODEL_TABLES,
  ...MANUSCRIPT_EDITION_TABLES,
  ...KNOWLEDGE_SOURCE_TABLES,
  ...EVENT_CONTEXT_TABLES,
  ...WORLD_FORK_TABLES,
}
export const ledgerTables = [...LEDGER_TX_TABLES, 'turnReceipts']

// The Core schema also drives the desktop indices. Preserve compound index
// names literally so a book opened here is still readable by an earlier build.
export function createLedgerStores(db) {
  for (const name of ledgerTables) {
    const [keyPath, ...fields] = schema[name].split(/,\s*/)
    const store = db.createObjectStore(name, { keyPath })
    for (const field of fields) {
      const index = field.replace(/^[*&]/, '')
      const key = index.startsWith('[') ? index.slice(1, -1).split('+') : index
      store.createIndex(index, key, {
        unique: field.startsWith('&'),
        multiEntry: field.startsWith('*'),
      })
    }
  }
}

// One book travels with its own branches. Never export the author, unrelated sessions or chat receipts.
function prefixes(bookId, name) {
  if (!bookId || scopeIdText(bookId) !== bookId) throw Error('无法核对作品编号。')
  const prefix = name === 'ledgerMeta' ? 'seq:' : ''
  return ['book', 'session'].map((domain) => prefix + encodeScopeKey({ domain, bookId }).slice(0, -2))
}
const index = (name) => (name === 'ledgerMeta' ? 'id' : 'scopeKey')
const inScope = (prefix) => IDBKeyRange.bound(prefix, prefix + '\uffff')

function domain(tables, schemaVersion = LEDGER_BACKUP_VERSION) {
  const counts = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]))
  return { schemaVersion, counts, tables }
}

export function selectBookLedger(ledger, bookId) {
  const tables = {}
  for (const [name, rows] of Object.entries(ledger.tables)) {
    const cuts = prefixes(bookId, name)
    tables[name] =
      name === 'turnReceipts'
        ? []
        : rows.filter((row) => cuts.some((start) => row[index(name)]?.startsWith(start)))
  }
  return domain(tables, ledger.schemaVersion)
}

async function collect(tx, bookId) {
  const tables = {}
  for (const name of ledgerTables) {
    const rows = (tables[name] = [])
    if (name === 'turnReceipts' || !tx.objectStoreNames.contains(name)) continue
    const store = tx.objectStore(name)
    const source = name === 'ledgerMeta' ? store : store.index(index(name))
    for (const prefix of prefixes(bookId, name)) {
      const matches = await source.getAll(inScope(prefix))
      for (const row of matches) rows.push(row)
    }
  }
  return domain(tables)
}

export const collectBookLedger = (db, bookId) => collect(db.tx, bookId)

// Inspect older Pinax records without opening a second manuscript library,
// creating an empty database or changing the original schema during preview.
export async function attachLegacyLedger(rows) {
  if (!rows.length) return
  let absent = false
  const source = await openDB(MEMORY_HISTORY_DB, undefined, {
    upgrade(db, from, to, tx) {
      tx.done.catch((error) => {
        absent = !from && error.name === 'AbortError'
      })
      tx.abort()
    },
  }).catch((error) => {
    if (!absent) throw error
  })
  if (!source) return
  try {
    if (source.version > 120) throw Error('本机账本版本较新，请更新后再导入。')
    const tables = ledgerTables.filter((name) => source.objectStoreNames.contains(name))
    if (tables.length) {
      await transaction(source, tables, 'readonly', async (tx) => {
        for (const row of rows) row.ledger = await collect(tx, row.bookId)
      })
    }
  } finally {
    source.close()
  }
}

export async function clearBookLedger(db, bookId) {
  for (const name of ledgerTables) {
    const store = db.tx.objectStore(name)
    for (const prefix of prefixes(bookId, name)) {
      const range = inScope(prefix)
      if (name === 'ledgerMeta') await store.delete(range)
      else await removeByIndex(store, index(name), range)
    }
  }
}

export async function restoreBookLedger(db, bookId, ledger) {
  validateLedgerDomain(ledger, ledger)
  const selected = selectBookLedger(ledger, bookId)
  if (Object.keys(ledger.tables).some((name) => ledger.counts[name] !== selected.counts[name])) {
    throw Error('备份中的见闻不属于本书。')
  }
  const result = await importLedgerDomain(db, ledger)
  if (!result.ok) throw Error(result.reason)
}
