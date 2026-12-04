import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const ResolveConnection = Rpc.make('ResolveConnection', {
  defect: RpcDefect,
  payload: { id: Uuid7, version: Schema.optionalKey(Schema.Date) },
  success: Schema.Union([
    Schema.Struct({
      status: Schema.Literals([
        'no-connection-string',
        'not-found',
        'unchanged',
      ]),
    }),
    Schema.Struct({
      connectionString: Schema.String,
      isPasswordExists: Schema.Boolean,
      status: Schema.Literal('modified'),
      updatedAt: Schema.Date,
    }),
  ]),
}).middleware(Auth)
