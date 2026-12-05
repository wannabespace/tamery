import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { NullableString, Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { ConnectionResource } from './schemas'

export const CreateConnectionResource = Rpc.make('CreateConnectionResource', {
  defect: RpcDefect,
  error: ConnectionNotFound,
  payload: {
    connectionId: Uuid,
    createdAt: Schema.optional(Schema.Date),
    id: Schema.optional(Uuid),
    name: NullableString,
  },
  success: Schema.UndefinedOr(ConnectionResource),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
