import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { AiProvidersChanged } from '@tamery/shared/errors/ai'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const ReorderAiProviders = makeRpc('ReorderAiProviders', {
  error: AiProvidersChanged,
  payload: {
    ids: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
}).middleware(Auth)
