import { createFactAdoption } from '@pinax/core/memory/ledger/factAdoption'
import { ledgerId } from '../memory/ledger/ledgerContract'

export const { saveWorldStatement } = createFactAdoption({ ledgerId })
