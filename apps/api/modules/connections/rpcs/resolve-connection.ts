import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { UuidV7 } from './create-connection'

export const ResolveConnection = Rpc.make('ResolveConnection', {
  payload: { id: UuidV7, version: Schema.optionalKey(Schema.Date) },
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
