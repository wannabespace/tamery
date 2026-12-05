import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { ConnectionNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { NullableString, Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Connection } from './schemas'

export const UpdateConnection = Rpc.make('UpdateConnection', {
  defect: RpcDefect,
  error: ConnectionNotFound,
  payload: {
    color: NullableString,
    connectionString: NullableString,
    id: Uuid,
    isPasswordExists: Schema.optional(Schema.Boolean),
    label: NullableString,
    name: Schema.optional(Schema.String),
    provider: Schema.optional(Schema.NullOr(Schema.Enum(Provider))),
    type: Schema.optional(Schema.Enum(ConnectionType)),
  },
  success: Connection,
}).middleware(Auth)
