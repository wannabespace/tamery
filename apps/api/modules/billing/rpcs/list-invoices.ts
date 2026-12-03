import { NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const ListInvoices = Rpc.make('ListInvoices', {
  error: NotFound,
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        amount: Schema.Number,
        createdAt: Schema.Date,
        id: Schema.String,
        status: Schema.NullOr(Schema.String),
        url: Schema.optional(Schema.NullOr(Schema.String)),
      })
    )
  ),
}).middleware(Auth)
