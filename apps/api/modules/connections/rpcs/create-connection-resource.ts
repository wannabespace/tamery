import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { NullableString, Uuid } from '../../../rpc/schemas'
import { ConnectionResource } from './schemas'

export const CreateConnectionResource = Rpc.make('CreateConnectionResource', {
  defect: RpcDefect,
  error: ConnectionNotFound,
  payload: {
    connectionId: Uuid,
    createdAt: Schema.optionalKey(Schema.Date),
    id: Schema.optionalKey(Uuid),
    name: NullableString,
  },
  success: Schema.UndefinedOr(ConnectionResource),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
