import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const ListInvoices = makeRpc('ListInvoices', {
  error: NotFound,
  success: Schema.Array(
    Schema.Struct({
      amount: Schema.Number,
      createdAt: Schema.Date,
      id: Schema.String,
      status: Schema.NullOr(Schema.String),
      url: Schema.optional(Schema.NullOr(Schema.String)),
    })
  ),
}).middleware(Auth)
