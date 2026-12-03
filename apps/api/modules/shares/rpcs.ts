import {
  ConnectionType,
  Dialect,
  Provider,
} from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { FILTER_OPERATORS, SQL_FILTER } from '@tamery/shared/filters'
import {
  ShareAccessError,
  ShareSavePayload,
  ShareUnlockError,
  ShareViewFields,
} from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc, RpcGroup, RpcMiddleware } from 'effect/rpc'
import { z } from 'zod'

import type { RequestInfo } from '../../rpc/context'
import { Auth, Permissions, RequestLog } from '../../rpc/middleware'

const Uuid = Schema.String.check(Schema.isUUID())

const withUserId = Schema.optionalKey(Schema.Literal(true))

export class ProxySecret extends RpcMiddleware.Service<
  ProxySecret,
  { requires: RequestInfo }
>()('shares/ProxySecret', { error: Forbidden }) {}

export const SharesRemovePayload = Schema.Struct({ id: Uuid })

export const ResolveConnectionStringPayload = Schema.Union([
  Schema.Struct({ resourceId: Schema.String, withUserId }),
  Schema.Struct({ connectionId: Schema.String, withUserId }),
])

export const SharesReportPayload = Schema.Struct({
  failing: Schema.Boolean,
  id: Uuid,
})

export const SharesResolvePayload = Schema.Struct({
  id: Uuid,
  token: Schema.NullOr(
    Schema.String.check(
      Schema.isPattern(z.regexes.hex),
      Schema.isMinLength(64),
      Schema.isMaxLength(64)
    )
  ),
  unlock: Schema.NullOr(
    Schema.Struct({ client: Schema.String, password: Schema.NonEmptyString })
  ),
})

const ShareFields = {
  createdAt: Schema.Date,
  description: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.Date),
  failingSince: Schema.NullOr(Schema.Date),
  id: Schema.String,
  maxRows: Schema.Number,
  name: Schema.String,
  refresh: Schema.Enum(ShareRefresh),
  schema: Schema.String,
  table: Schema.String,
  updatedAt: Schema.Date,
  view: Schema.Struct({
    columnTypes: ShareViewFields.columnTypes,
    columns: ShareViewFields.columns,
    filters: Schema.mutable(
      Schema.Array(
        Schema.Struct({
          column: Schema.String,
          disabled: Schema.optionalKey(Schema.Boolean),
          path: Schema.optionalKey(
            Schema.mutable(
              Schema.Array(Schema.Union([Schema.String, Schema.Number]))
            )
          ),
          ref: Schema.Struct({
            hasValue: Schema.optionalKey(Schema.Boolean),
            isArray: Schema.optionalKey(Schema.Boolean),
            label: Schema.String,
            operator: Schema.Literals([
              ...FILTER_OPERATORS,
              SQL_FILTER.operator,
            ]),
            symbol: Schema.String,
          }),
          values: Schema.mutable(Schema.Array(Schema.Unknown)),
          via: Schema.optionalKey(
            Schema.Struct({
              key: Schema.String,
              schema: Schema.String,
              table: Schema.String,
              target: Schema.String,
            })
          ),
        })
      )
    ),
    orderBy: ShareViewFields.orderBy,
  }),
}

export const SharedTable = Schema.Struct({
  ...ShareFields,
  connection: Schema.NullOr(
    Schema.Struct({
      label: Schema.NullOr(Schema.String),
      name: Schema.String,
      provider: Schema.NullOr(Schema.Enum(Provider)),
      type: Schema.Enum(ConnectionType),
    })
  ),
  connectionResourceId: Schema.String,
  hasPassword: Schema.Boolean,
})

export const ResolvedShare = Schema.Struct({
  ...ShareFields,
  connectionString: Schema.String,
  dialect: Schema.Enum(Dialect),
  token: Schema.NullOr(Schema.String),
})

export const SharesRpcs = RpcGroup.make(
  Rpc.make('internal.proxy.resolveConnectionString', {
    error: Schema.Union([Forbidden, NotFound]),
    payload: ResolveConnectionStringPayload,
    success: Schema.Union([
      Schema.String,
      Schema.Struct({ connectionString: Schema.String, userId: Schema.String }),
    ]),
  })
    .middleware(Auth)
    .middleware(ProxySecret),
  Rpc.make('internal.shares.report', {
    payload: SharesReportPayload,
  }).middleware(ProxySecret),
  Rpc.make('internal.shares.resolve', {
    error: Schema.Union([ShareAccessError, ShareUnlockError]),
    payload: SharesResolvePayload,
    success: ResolvedShare,
  }).middleware(ProxySecret),
  Rpc.make('shares.list', {
    success: Schema.Array(SharedTable),
  }).middleware(Auth),
  Rpc.make('shares.remove', {
    payload: SharesRemovePayload,
  }).middleware(Auth),
  Rpc.make('shares.save', {
    error: Schema.Union([
      FreeShareLimitReached,
      ShareNotSynced,
      ShareReadOnly,
      ShareTargetGone,
    ]),
    payload: ShareSavePayload,
    success: Schema.UndefinedOr(Schema.Struct({ id: Schema.String })),
  }).middleware(Permissions)
).middleware(RequestLog)
