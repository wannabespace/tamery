import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth, ProxySecret } from '../middleware'

const withUserId = Schema.optional(Schema.Literal(true))

export const ResolveConnectionString = makeRpc('ResolveConnectionString', {
  error: Schema.Union([Forbidden, NotFound]),
  payload: Schema.Union([
    Schema.Struct({ resourceId: Schema.String, withUserId }),
    Schema.Struct({ connectionId: Schema.String, withUserId }),
  ]),
  success: Schema.Union([
    Schema.String,
    Schema.Struct({ connectionString: Schema.String, userId: Schema.String }),
  ]),
})
  .middleware(Auth)
  .middleware(ProxySecret)
