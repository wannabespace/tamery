import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const Uuid = Schema.String.check(Schema.isUUID())

export const SavedQuery = Schema.Struct({
  connectionResourceId: Schema.String,
  createdAt: Schema.Date,
  id: Schema.String,
  name: Schema.String,
  query: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
})

export const CreateSavedQuery = Rpc.make('CreateSavedQuery', {
  error: ConnectionResourceNotFound,
  payload: {
    connectionResourceId: Uuid,
    createdAt: Schema.optionalKey(Schema.Date),
    id: Schema.optionalKey(Uuid),
    name: Schema.String,
    query: Schema.String,
  },
  success: Schema.UndefinedOr(SavedQuery),
}).middleware(Auth)

export const SavedQueryEvents = Rpc.make('SavedQueryEvents', {
  stream: true,
  success: Schema.Union([SyncChange(SavedQuery), KeepAlive]),
}).middleware(Auth)

export const RemoveSavedQuery = Rpc.make('RemoveSavedQuery', {
  payload: { id: Schema.String.check(Schema.isUUID(7)) },
}).middleware(Auth)

export const SyncSavedQueries = Rpc.make('SyncSavedQueries', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(SavedQuery))),
}).middleware(Auth)

export const UpdateSavedQuery = Rpc.make('UpdateSavedQuery', {
  error: SavedQueryNotFound,
  payload: { id: Uuid, name: Schema.optionalKey(Schema.String) },
  success: SavedQuery,
}).middleware(Auth)

export const QueriesRpcs = RpcGroup.make(
  CreateSavedQuery,
  SavedQueryEvents,
  RemoveSavedQuery,
  SyncSavedQueries,
  UpdateSavedQuery
).middleware(RequestLog)
