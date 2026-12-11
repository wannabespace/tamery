import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { NullableString, Uuid, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { Connection } from './schemas'

export const UpdateConnection = makeRpc('UpdateConnection', {
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: {
    color: NullableString,
    connectionString: NullableString,
    id: Uuid,
    isPasswordExists: Schema.optional(Schema.Boolean),
    label: NullableString,
    name: Schema.optional(Schema.String),
    provider: Schema.optional(Schema.NullOr(Schema.Enum(Provider))),
    type: Schema.optional(Schema.Enum(ConnectionType)),
    workspaceMachineId: Schema.optional(Schema.NullOr(Uuid7)),
  },
  success: Connection,
}).middleware(Auth)
