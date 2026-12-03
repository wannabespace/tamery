import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { NullableString, Row } from './create-connection'
import { Uuid } from './update-connection'

export const ConnectionResource = Schema.Struct({
  ...Row,
  connectionId: Schema.String,
  name: Schema.NullOr(Schema.String),
})

export const CreateConnectionResource = Rpc.make('CreateConnectionResource', {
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
