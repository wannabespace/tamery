import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { NullableString, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Connection } from './schemas'

export const CreateConnection = Rpc.make('CreateConnection', {
  defect: RpcDefect,
  error: NotWorkspaceEditor,
  payload: {
    color: NullableString,
    connectionString: NullableString,
    createdAt: Schema.optional(Schema.Date),
    id: Uuid7,
    isPasswordExists: Schema.Boolean,
    label: NullableString,
    name: Schema.String,
    provider: Schema.optional(Schema.NullOr(Schema.Enum(Provider))),
    syncType: Schema.Enum(SyncType),
    type: Schema.Enum(ConnectionType),
    workspaceId: NullableString,
  },
  success: Schema.UndefinedOr(Connection),
}).middleware(Auth)
