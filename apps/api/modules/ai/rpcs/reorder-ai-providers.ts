import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { AiProvidersChanged } from '@tamery/shared/errors/ai'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ProviderId } from './list-ai-providers'

export const ReorderAiProviders = Rpc.make('ReorderAiProviders', {
  error: AiProvidersChanged,
  payload: {
    ids: Schema.Array(ProviderId).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
}).middleware(Auth)
