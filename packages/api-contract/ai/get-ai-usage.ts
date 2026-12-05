import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

const Tokens = Schema.NullOr(Schema.Number)

export const GetAiUsage = makeRpc('GetAiUsage', {
  payload: {
    from: Schema.optional(Schema.Date),
    to: Schema.optional(Schema.Date),
  },
  success: Schema.Array(
    Schema.Struct({
      calls: Schema.Number,
      cost: Tokens,
      inputTokens: Tokens,
      month: Schema.String,
      outputTokens: Tokens,
      ownKey: Schema.Boolean,
    })
  ),
}).middleware(Auth)
