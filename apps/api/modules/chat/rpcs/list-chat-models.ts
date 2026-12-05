import { CHAT_EFFORTS } from '@tamery/ai/models/settings'
import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'

export const ListChatModels = Rpc.make('ListChatModels', {
  defect: RpcDefect,
  payload: {
    agentIds: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
  success: Schema.Struct({
    maxCompactAt: Schema.Number,
    models: Schema.Array(
      Schema.Struct({
        available: Schema.Boolean,
        capability: Schema.NullOr(Schema.Number),
        cheap: Schema.Boolean,
        context: Schema.Number,
        created: Schema.NullOr(Schema.Number),
        defaultEffort: Schema.Literals(CHAT_EFFORTS),
        efforts: Schema.Array(Schema.Literals(CHAT_EFFORTS)),
        id: Schema.String,
        name: Schema.String,
        price: Schema.NullOr(
          Schema.Struct({
            cacheRead: Schema.NullOr(Schema.Number),
            input: Schema.Number,
            output: Schema.Number,
          })
        ),
        provider: Schema.String,
        series: Schema.String,
        tier: Schema.Literals(['balanced', 'fast', 'flagship']),
        via: Schema.NullOr(Schema.String),
      })
    ),
  }),
}).middleware(AiPermissions)
