import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

const Tokens = Schema.NullOr(Schema.Number)

export const GetAiUsage = Rpc.make('GetAiUsage', {
  payload: {
    from: Schema.optionalKey(Schema.Date),
    to: Schema.optionalKey(Schema.Date),
  },
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        calls: Schema.Number,
        cost: Tokens,
        inputTokens: Tokens,
        month: Schema.String,
        outputTokens: Tokens,
        ownKey: Schema.Boolean,
      })
    )
  ),
}).middleware(Auth)
