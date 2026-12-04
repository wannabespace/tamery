import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { NullableString, Uuid } from '../../../rpc/schemas'
import { Connection } from './schemas'

export const UpdateConnection = Rpc.make('UpdateConnection', {
  defect: RpcDefect,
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
