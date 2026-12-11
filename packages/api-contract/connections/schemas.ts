import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Schema } from 'effect'

import { RowFields } from '../schemas'

export const Connection = Schema.Struct({
  ...RowFields,
  color: Schema.NullOr(Schema.String),
  isPasswordExists: Schema.Boolean,
  label: Schema.NullOr(Schema.String),
  name: Schema.String,
  provider: Schema.NullOr(Schema.Enum(Provider)),
  syncType: Schema.Enum(SyncType),
  type: Schema.Enum(ConnectionType),
  userId: Schema.NullOr(Schema.String),
  workspaceId: Schema.String,
  workspaceMachineId: Schema.NullOr(Schema.String),
})

export const ConnectionResource = Schema.Struct({
  ...RowFields,
  connectionId: Schema.String,
  name: Schema.NullOr(Schema.String),
})
