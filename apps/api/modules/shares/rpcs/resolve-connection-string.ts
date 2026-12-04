import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, ProxySecret } from '../../../rpc/middleware'

const withUserId = Schema.optionalKey(Schema.Literal(true))

export const ResolveConnectionString = Rpc.make('ResolveConnectionString', {
  defect: RpcDefect,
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
