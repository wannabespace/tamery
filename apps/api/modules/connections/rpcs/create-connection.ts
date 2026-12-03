import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const UuidV7 = Schema.String.check(Schema.isUUID(7))

export const NullableString = Schema.optionalKey(Schema.NullOr(Schema.String))

export const Row = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
}

export const Connection = Schema.Struct({
  ...Row,
  color: Schema.NullOr(Schema.String),
  isPasswordExists: Schema.Boolean,
  label: Schema.NullOr(Schema.String),
  name: Schema.String,
  provider: Schema.NullOr(Schema.Enum(Provider)),
  syncType: Schema.Enum(SyncType),
  type: Schema.Enum(ConnectionType),
  userId: Schema.NullOr(Schema.String),
  workspaceId: Schema.String,
})

export const CreateConnection = Rpc.make('CreateConnection', {
  error: NotWorkspaceEditor,
  payload: {
    color: NullableString,
    connectionString: NullableString,
    createdAt: Schema.optionalKey(Schema.Date),
    id: UuidV7,
    isPasswordExists: Schema.Boolean,
    label: NullableString,
    name: Schema.String,
    provider: Schema.optionalKey(Schema.NullOr(Schema.Enum(Provider))),
    syncType: Schema.Enum(SyncType),
    type: Schema.Enum(ConnectionType),
    workspaceId: NullableString,
  },
  success: Schema.UndefinedOr(Connection),
}).middleware(Auth)
