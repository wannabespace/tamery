import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const GetCredits = Rpc.make('GetCredits', {
  defect: RpcDefect,
  success: Schema.Struct({
    autoTopUp: Schema.Struct({
      amount: Schema.NullOr(Schema.Number),
      enabled: Schema.Boolean,
      failedAt: Schema.NullOr(Schema.Date),
      threshold: Schema.NullOr(Schema.Number),
    }),
    balance: Schema.Number,
    included: Schema.Struct({
      budget: Schema.Number,
      since: Schema.Date,
      spent: Schema.Number,
    }),
    topUps: Schema.Array(
      Schema.Struct({
        amount: Schema.Number,
        automatic: Schema.Boolean,
        createdAt: Schema.Date,
        id: Schema.String,
      })
    ),
  }),
}).middleware(Auth)
