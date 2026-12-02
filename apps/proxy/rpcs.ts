import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { QueryOutput } from '@tamery/query-proxy/serializer'
import { columnKind } from '@tamery/shared/column-kind'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { FILTERS_LIST } from '@tamery/shared/filters'
import type { Filter } from '@tamery/shared/filters/types'
import type { Handled } from '@tamery/shared/rpc'
import { SHARE_MAX_PAGES } from '@tamery/shared/share'
import { Effect, Schema, SchemaIssue, SchemaTransformation } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  CertificateFilesUnreadable,
  ConnectionError,
  MachineCredentialsUnsupported,
  PrivateHost,
  ShareError,
  ShareHostPrivate,
  ShareUnavailable,
  ShareUnreachable,
  TooManyDatabaseReads,
} from './errors'
import type * as shares from './routers/shares'
import { RequestLog, WebOrigin } from './rpc/middleware'

const Uuid = Schema.String.check(Schema.isUUID())
const ShareToken = Schema.String.check(Schema.isPattern(/^[\dA-Fa-f]{64}$/u))

const SHARED_FILTERS = new Map<string, Filter>(
  FILTERS_LIST.map((filter) => [filter.operator, filter])
)

// WARN(security): Only the operator is read: the rest of `ref` decides how values reach SQL, and a SQL filter would run its author's text.
const SharedFilterRef = Schema.Struct({ operator: Schema.String }).pipe(
  Schema.decodeTo(
    Schema.declare((value): value is Filter =>
      [...SHARED_FILTERS.values()].some((filter) => filter === value)
    ),
    SchemaTransformation.transformEffect({
      decode: ({ operator }) => {
        const filter = SHARED_FILTERS.get(operator)
        return filter
          ? Effect.succeed(filter)
          : Effect.fail(
              new SchemaIssue.InvalidValue(
                { message: 'must be a filter other than SQL' },
                operator
              )
            )
      },
      encode: (filter) => Effect.succeed({ operator: filter.operator }),
    })
  )
)

export const SharesCheckPayload = Schema.Struct({
  columnTypes: Schema.mutable(
    Schema.Array(Schema.Struct({ id: Schema.String, type: Schema.String }))
  ),
  columns: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        kind: Schema.Literals(columnKind.options),
        type: Schema.NullOr(Schema.String),
      })
    )
  ).check(Schema.isMinLength(1)),
  dialect: Schema.Enum(Dialect),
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
        ref: SharedFilterRef,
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
  orderBy: Schema.Record(Schema.String, Schema.Literals(['ASC', 'DESC'])),
  resourceId: Uuid,
  schema: Schema.String,
  table: Schema.String,
})

export const SharesAccessPayload = Schema.Struct({
  id: Uuid,
  token: Schema.NullOr(ShareToken),
})

export const SharesRowsPayload = Schema.Struct({
  ...SharesAccessPayload.fields,
  page: Schema.Number.check(
    Schema.isInt(),
    Schema.isBetween({ maximum: SHARE_MAX_PAGES, minimum: 1 })
  ),
})

export const SharesUnlockPayload = Schema.Struct({
  id: Uuid,
  password: Schema.String.check(Schema.isNonEmpty()),
})

export const SharesRpcs = RpcGroup.make(
  Rpc.make('shares.check', {
    error: Schema.Union([ConnectionError, ShareHostPrivate, ShareUnreachable]),
    payload: SharesCheckPayload,
  }).middleware(WebOrigin),
  Rpc.make('shares.info', {
    error: ShareError,
    payload: SharesAccessPayload,
    success: QueryOutput<Handled<typeof shares.info>>(),
  }),
  Rpc.make('shares.rows', {
    error: Schema.Union([ShareError, ShareUnavailable, TooManyDatabaseReads]),
    payload: SharesRowsPayload,
    success: QueryOutput<Handled<typeof shares.rows>>(),
  }),
  Rpc.make('shares.unlock', {
    error: ShareError,
    payload: SharesUnlockPayload,
    success: QueryOutput<Handled<typeof shares.unlock>>(),
  })
).middleware(RequestLog)

export const QueryRpcs = makeQueryRpcs(
  Schema.Union([
    CertificateFilesUnreadable,
    ConnectionError,
    MachineCredentialsUnsupported,
    PrivateHost,
  ])
)
  .middleware(WebOrigin)
  .middleware(RequestLog)

export const ProxyRpcs = QueryRpcs.merge(SharesRpcs)
