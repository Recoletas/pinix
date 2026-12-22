import {
  LEDGER_V4_TABLES,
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
export const writingLedgerSchema = Object.fromEntries(ledgerTables.map((name) => [name, schema[name]]))

// One book travels with its own branches. Never export the author, unrelated sessions or chat receipts.
function prefixes(bookId, name) {
  if (!bookId || scopeIdText(bookId) !== bookId) throw Error('无法核对作品编号。')
  const prefix = name === 'ledgerMeta' ? 'seq:' : ''
  return ['book', 'session'].map((domain) => prefix + encodeScopeKey({ domain, bookId }).slice(0, -2))
}
const index = (name) => (name === 'ledgerMeta' ? 'id' : 'scopeKey')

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

export async function collectBookLedger(db, bookId) {
  const tables = {}
  for (const name of ledgerTables) {
    tables[name] =
      name === 'turnReceipts'
        ? []
        : await db.table(name).where(index(name)).startsWithAnyOf(prefixes(bookId, name)).toArray()
  }
  return domain(tables)
}

export async function clearBookLedger(db, bookId) {
  for (const name of ledgerTables) {
    await db.table(name).where(index(name)).startsWithAnyOf(prefixes(bookId, name)).delete()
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
