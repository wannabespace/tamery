import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Connection, NullableString } from './create-connection'

export const Uuid = Schema.String.check(Schema.isUUID())

export const UpdateConnection = Rpc.make('UpdateConnection', {
  error: ConnectionNotFound,
  payload: {
    color: NullableString,
    connectionString: NullableString,
    id: Uuid,
    isPasswordExists: Schema.optionalKey(Schema.Boolean),
    label: NullableString,
    name: Schema.optionalKey(Schema.String),
    provider: Schema.optionalKey(Schema.NullOr(Schema.Enum(Provider))),
    type: Schema.optionalKey(Schema.Enum(ConnectionType)),
  },
  success: Connection,
}).middleware(Auth)
