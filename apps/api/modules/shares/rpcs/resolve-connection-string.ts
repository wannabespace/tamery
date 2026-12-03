import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, ProxySecret } from '../../../rpc/middleware'

const withUserId = Schema.optionalKey(Schema.Literal(true))

export const ResolveConnectionString = Rpc.make('ResolveConnectionString', {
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
