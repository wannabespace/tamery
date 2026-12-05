import { SAFE_ENTRY_NAME } from '@tamery/shared/ai/safe-storage'
import { Schema } from 'effect'

export const SafeEntryName = Schema.String.check(
  Schema.isPattern(SAFE_ENTRY_NAME)
)
