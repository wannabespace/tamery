import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ConnectionNotFound,
  ConnectionResourceNotFound,
  NotWorkspaceEditor,
  SchemaNoteNotFound,
} from '@tamery/shared/errors/connections'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncPayload } from '../../rpc/schemas'
import type * as connections from './routers/connections'
import type * as connectionsResources from './routers/connections-resources'
import type * as schemaNotes from './routers/schema-notes'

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

export const ConnectionsRpcs = RpcGroup.make(
  Rpc.make('connections.create', {
    error: NotWorkspaceEditor,
    payload: ConnectionsCreatePayload,
    success: Output<Handled<typeof connections.create>>(),
  }).middleware(Auth),
  Rpc.make('connections.events', {
    stream: true,
    success: Output<Handled<typeof connections.events>>(),
  }).middleware(Auth),
  Rpc.make('connections.move', {
    error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
    payload: ConnectionsMovePayload,
    success: Output<Handled<typeof connections.move>>(),
  }).middleware(Auth),
  Rpc.make('connections.remove', {
    error: NotWorkspaceEditor,
    payload: IdPayload,
    success: Output<Handled<typeof connections.remove>>(),
  }).middleware(Auth),
  Rpc.make('connections.resolve', {
    payload: ConnectionsResolvePayload,
    success: Output<Handled<typeof connections.resolve>>(),
  }).middleware(Auth),
  Rpc.make('connections.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof connections.sync>>(),
  }).middleware(Auth),
  Rpc.make('connections.update', {
    error: ConnectionNotFound,
    payload: ConnectionsUpdatePayload,
    success: Output<Handled<typeof connections.update>>(),
  }).middleware(Auth),
  Rpc.make('connectionsResources.create', {
    error: ConnectionNotFound,
    payload: ConnectionsResourcesCreatePayload,
    success: Output<Handled<typeof connectionsResources.create>>(),
  }).middleware(Auth),
  Rpc.make('connectionsResources.events', {
    stream: true,
    success: Output<Handled<typeof connectionsResources.events>>(),
  }).middleware(Auth),
  Rpc.make('connectionsResources.remove', {
    payload: IdPayload,
    success: Output<Handled<typeof connectionsResources.remove>>(),
  }).middleware(Auth),
  Rpc.make('connectionsResources.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof connectionsResources.sync>>(),
  }).middleware(Auth),
  Rpc.make('schemaNotes.create', {
    error: ConnectionResourceNotFound,
    payload: SchemaNotesCreatePayload,
    success: Output<Handled<typeof schemaNotes.create>>(),
  }).middleware(Auth),
  Rpc.make('schemaNotes.events', {
    stream: true,
    success: Output<Handled<typeof schemaNotes.events>>(),
  }).middleware(Auth),
  Rpc.make('schemaNotes.remove', {
    payload: IdPayload,
    success: Output<Handled<typeof schemaNotes.remove>>(),
  }).middleware(Auth),
  Rpc.make('schemaNotes.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof schemaNotes.sync>>(),
  }).middleware(Auth),
  Rpc.make('schemaNotes.update', {
    error: SchemaNoteNotFound,
    payload: SchemaNotesUpdatePayload,
    success: Output<Handled<typeof schemaNotes.update>>(),
  }).middleware(Auth)
).middleware(RequestLog)
