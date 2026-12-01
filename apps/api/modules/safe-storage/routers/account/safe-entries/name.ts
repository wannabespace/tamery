import { SAFE_ENTRY_NAME } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'

export const safeEntryName = Schema.String.check(
  Schema.isPattern(SAFE_ENTRY_NAME)
)
