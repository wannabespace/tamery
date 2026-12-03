import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const Uuid = Schema.String.check(Schema.isUUID())

export const QueriesCreatePayload = Schema.Struct({
  connectionResourceId: Uuid,
  createdAt: Schema.optionalKey(Schema.Date),
  id: Schema.optionalKey(Uuid),
  name: Schema.String,
  query: Schema.String,
})

export const QueriesRemovePayload = Schema.Struct({
  id: Schema.String.check(Schema.isUUID(7)),
})

export const QueriesUpdatePayload = Schema.Struct({
  id: Uuid,
  name: Schema.optionalKey(Schema.String),
})

export const SavedQuery = Schema.Struct({
  connectionResourceId: Schema.String,
  createdAt: Schema.Date,
  id: Schema.String,
  name: Schema.String,
  query: Schema.String,
  updatedAt: Schema.Date,
  userId: Schema.String,
})

export const QueriesRpcs = RpcGroup.make(
  Rpc.make('CreateSavedQuery', {
    error: ConnectionResourceNotFound,
    payload: QueriesCreatePayload,
    success: Schema.UndefinedOr(SavedQuery),
  }).middleware(Auth),
  Rpc.make('SavedQueryEvents', {
    stream: true,
    success: Schema.Union([SyncChange(SavedQuery), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('RemoveSavedQuery', {
    payload: QueriesRemovePayload,
  }).middleware(Auth),
  Rpc.make('SyncSavedQueries', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(SyncChange(SavedQuery))),
  }).middleware(Auth),
  Rpc.make('UpdateSavedQuery', {
    error: SavedQueryNotFound,
    payload: QueriesUpdatePayload,
    success: SavedQuery,
  }).middleware(Auth)
).middleware(RequestLog)
