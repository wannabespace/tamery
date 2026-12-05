import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { NullableString, Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { ConnectionResource } from './schemas'

export const CreateConnectionResource = makeRpc('CreateConnectionResource', {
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
