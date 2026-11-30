import { AI_KEY_PROVIDERS } from '@tamery/shared/ai-key'
import { objectEntries } from '@tamery/shared/utils'
import { Schema } from 'effect'

export const aiKeyProvider = Schema.Literals(
  objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider)
)
