import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ConnectionNotFound,
  ConnectionResourceNotFound,
  NotWorkspaceEditor,
  SchemaNoteNotFound,
} from '@tamery/shared/errors/connections'
import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, LogPayload, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const Uuid = Schema.String.check(Schema.isUUID())
const UuidV7 = Schema.String.check(Schema.isUUID(7))
const NullableString = Schema.optionalKey(Schema.NullOr(Schema.String))
const NoteText = Schema.String.check(Schema.isMaxLength(SCHEMA_NOTE_LIMIT))

const Row = {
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

export const ConnectionResource = Schema.Struct({
  ...Row,
  connectionId: Schema.String,
  name: Schema.NullOr(Schema.String),
})

export const SchemaNote = Schema.Struct({
  ...Row,
  column: Schema.NullOr(Schema.String),
  connectionResourceId: Schema.String,
  note: Schema.String,
  schema: Schema.NullOr(Schema.String),
  table: Schema.NullOr(Schema.String),
  userId: Schema.String,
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

export const ConnectionEvents = Rpc.make('ConnectionEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Connection), KeepAlive]),
}).middleware(Auth)

export const MoveConnection = Rpc.make('MoveConnection', {
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: { id: UuidV7, workspaceId: UuidV7 },
}).middleware(Auth)

export const RemoveConnection = Rpc.make('RemoveConnection', {
  error: NotWorkspaceEditor,
  payload: { id: UuidV7 },
}).middleware(Auth)

export const ResolveConnection = Rpc.make('ResolveConnection', {
  payload: { id: UuidV7, version: Schema.optionalKey(Schema.Date) },
  success: Schema.Union([
    Schema.Struct({
      status: Schema.Literals([
        'no-connection-string',
        'not-found',
        'unchanged',
      ]),
    }),
    Schema.Struct({
      connectionString: Schema.String,
      isPasswordExists: Schema.Boolean,
      status: Schema.Literal('modified'),
      updatedAt: Schema.Date,
    }),
  ]),
}).middleware(Auth)

export const SyncConnections = Rpc.make('SyncConnections', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Connection))),
}).middleware(Auth)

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

export const ConnectionResourceEvents = Rpc.make('ConnectionResourceEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ConnectionResource), KeepAlive]),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const RemoveConnectionResource = Rpc.make('RemoveConnectionResource', {
  payload: { id: UuidV7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const SyncConnectionResources = Rpc.make('SyncConnectionResources', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(ConnectionResource))),
})
  .middleware(Auth)
  .annotate(LogPayload, true)

export const CreateSchemaNote = Rpc.make('CreateSchemaNote', {
  error: ConnectionResourceNotFound,
  payload: {
    column: NullableString,
    connectionResourceId: Uuid,
    createdAt: Schema.optionalKey(Schema.Date),
    id: Schema.optionalKey(Uuid),
    note: NoteText,
    schema: NullableString,
    table: NullableString,
  },
  success: Schema.UndefinedOr(SchemaNote),
}).middleware(Auth)

export const SchemaNoteEvents = Rpc.make('SchemaNoteEvents', {
  stream: true,
  success: Schema.Union([SyncChange(SchemaNote), KeepAlive]),
}).middleware(Auth)

export const RemoveSchemaNote = Rpc.make('RemoveSchemaNote', {
  payload: { id: UuidV7 },
}).middleware(Auth)

export const SyncSchemaNotes = Rpc.make('SyncSchemaNotes', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(SchemaNote))),
}).middleware(Auth)

export const UpdateSchemaNote = Rpc.make('UpdateSchemaNote', {
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optionalKey(NoteText) },
  success: SchemaNote,
}).middleware(Auth)

export const ConnectionsRpcs = RpcGroup.make(
  CreateConnection,
  ConnectionEvents,
  MoveConnection,
  RemoveConnection,
  ResolveConnection,
  SyncConnections,
  UpdateConnection,
  CreateConnectionResource,
  ConnectionResourceEvents,
  RemoveConnectionResource,
  SyncConnectionResources,
  CreateSchemaNote,
  SchemaNoteEvents,
  RemoveSchemaNote,
  SyncSchemaNotes,
  UpdateSchemaNote
).middleware(RequestLog)
