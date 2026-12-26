import { createKnowledgeLedgerModule } from '@pinax/core/memory/ledger/knowledgeLedger'
import { ledgerId } from '../memory/ledger/ledgerContract'

// A private manuscript always supplies its own transaction to these Core operations.
export const { recordKnowledgeEvent, readCharacterKnowledge } = createKnowledgeLedgerModule({ ledgerId })
