import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { AiProvidersChanged } from '@tamery/shared/errors/ai'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const ReorderAiProviders = Rpc.make('ReorderAiProviders', {
  defect: RpcDefect,
  error: AiProvidersChanged,
  payload: {
    ids: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
}).middleware(Auth)
