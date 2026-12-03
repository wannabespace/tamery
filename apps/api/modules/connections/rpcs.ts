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

import { LogPayload } from '~/rpc/middleware'

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const Uuid = Schema.String.check(Schema.isUUID())
const UuidV7 = Schema.String.check(Schema.isUUID(7))
const NullableString = Schema.optionalKey(Schema.NullOr(Schema.String))
const NoteText = Schema.String.check(Schema.isMaxLength(SCHEMA_NOTE_LIMIT))

export const IdPayload = Schema.Struct({ id: UuidV7 })

export const ConnectionsCreatePayload = Schema.Struct({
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
})

export const ConnectionsMovePayload = Schema.Struct({
  id: UuidV7,
  workspaceId: UuidV7,
})

export const ConnectionsResolvePayload = Schema.Struct({
  id: UuidV7,
  version: Schema.optionalKey(Schema.Date),
})

export const ConnectionsUpdatePayload = Schema.Struct({
  color: NullableString,
  connectionString: NullableString,
  id: Uuid,
  isPasswordExists: Schema.optionalKey(Schema.Boolean),
  label: NullableString,
  name: Schema.optionalKey(Schema.String),
  provider: Schema.optionalKey(Schema.NullOr(Schema.Enum(Provider))),
  type: Schema.optionalKey(Schema.Enum(ConnectionType)),
})

export const ConnectionsResourcesCreatePayload = Schema.Struct({
  connectionId: Uuid,
  createdAt: Schema.optionalKey(Schema.Date),
  id: Schema.optionalKey(Uuid),
  name: NullableString,
})

export const SchemaNotesCreatePayload = Schema.Struct({
  column: NullableString,
  connectionResourceId: Uuid,
  createdAt: Schema.optionalKey(Schema.Date),
  id: Schema.optionalKey(Uuid),
  note: NoteText,
  schema: NullableString,
  table: NullableString,
})

export const SchemaNotesUpdatePayload = Schema.Struct({
  id: Uuid,
  note: Schema.optionalKey(NoteText),
})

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

export const ConnectionResolution = Schema.Union([
  Schema.Struct({
    status: Schema.Literals(['no-connection-string', 'not-found', 'unchanged']),
  }),
  Schema.Struct({
    connectionString: Schema.String,
    isPasswordExists: Schema.Boolean,
    status: Schema.Literal('modified'),
    updatedAt: Schema.Date,
  }),
])

export const ConnectionsRpcs = RpcGroup.make(
  Rpc.make('CreateConnection', {
    error: NotWorkspaceEditor,
    payload: ConnectionsCreatePayload,
    success: Schema.UndefinedOr(Connection),
  }).middleware(Auth),
  Rpc.make('ConnectionEvents', {
    stream: true,
    success: Schema.Union([SyncChange(Connection), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('MoveConnection', {
    error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
    payload: ConnectionsMovePayload,
  }).middleware(Auth),
  Rpc.make('RemoveConnection', {
    error: NotWorkspaceEditor,
    payload: IdPayload,
  }).middleware(Auth),
  Rpc.make('ResolveConnection', {
    payload: ConnectionsResolvePayload,
    success: ConnectionResolution,
  }).middleware(Auth),
  Rpc.make('SyncConnections', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(Connection))),
  }).middleware(Auth),
  Rpc.make('UpdateConnection', {
    error: ConnectionNotFound,
    payload: ConnectionsUpdatePayload,
    success: Connection,
  }).middleware(Auth),
  Rpc.make('CreateConnectionResource', {
    error: ConnectionNotFound,
    payload: ConnectionsResourcesCreatePayload,
    success: Schema.UndefinedOr(ConnectionResource),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('ConnectionResourceEvents', {
    stream: true,
    success: Schema.Union([SyncChange(ConnectionResource), KeepAlive]),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('RemoveConnectionResource', {
    payload: IdPayload,
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('SyncConnectionResources', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(ConnectionResource))),
  })
    .middleware(Auth)
    .annotate(LogPayload, true),
  Rpc.make('CreateSchemaNote', {
    error: ConnectionResourceNotFound,
    payload: SchemaNotesCreatePayload,
    success: Schema.UndefinedOr(SchemaNote),
  }).middleware(Auth),
  Rpc.make('SchemaNoteEvents', {
    stream: true,
    success: Schema.Union([SyncChange(SchemaNote), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('RemoveSchemaNote', {
    payload: IdPayload,
  }).middleware(Auth),
  Rpc.make('SyncSchemaNotes', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(SchemaNote))),
  }).middleware(Auth),
  Rpc.make('UpdateSchemaNote', {
    error: SchemaNoteNotFound,
    payload: SchemaNotesUpdatePayload,
    success: SchemaNote,
  }).middleware(Auth)
).middleware(RequestLog)
