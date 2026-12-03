import { ResolveShare } from '@tamery/api/modules/shares/rpcs'
import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import {
  ShareHostPrivate,
  ShareUnavailable,
  ShareUnreachable,
} from '@tamery/shared/errors/shares'
import { OutputValues } from '@tamery/shared/rpc'
import { SHARE_MAX_PAGES, ShareViewFields } from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  CertificateFilesUnreadable,
  ConnectionError,
  MachineCredentialsUnsupported,
  PrivateHost,
  ShareError,
  TooManyDatabaseReads,
} from './errors'
import { RequestLog, WebOrigin } from './rpc/middleware'

const Uuid = Schema.String.check(Schema.isUUID())
const ShareToken = Schema.String.check(Schema.isPattern(/^[\dA-Fa-f]{64}$/u))

export const SharesCheckPayload = Schema.Struct({
  ...ShareViewFields,
  dialect: Schema.Enum(Dialect),
  resourceId: Uuid,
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
  Rpc.make('CheckShare', {
    error: Schema.Union([ConnectionError, ShareHostPrivate, ShareUnreachable]),
    payload: SharesCheckPayload,
  }).middleware(WebOrigin),
  Rpc.make('GetShareInfo', {
    error: ShareError,
    payload: SharesAccessPayload,
    success: Schema.Struct({
      description: Schema.NullOr(Schema.String),
      filters: ResolveShare.successSchema.fields.view.fields.filters,
      name: Schema.String,
    }),
  }),
  Rpc.make('GetShareRows', {
    error: Schema.Union([ShareError, ShareUnavailable, TooManyDatabaseReads]),
    payload: SharesRowsPayload,
    success: Schema.Struct({
      columns: ShareViewFields.columns,
      fetchedAt: Schema.Date,
      hasMore: Schema.Boolean,
      orderBy: ShareViewFields.orderBy,
      refresh: Schema.Enum(ShareRefresh),
      rows: Schema.Array(OutputValues),
    }),
  }),
  Rpc.make('UnlockShare', {
    error: ShareError,
    payload: SharesUnlockPayload,
    success: Schema.Struct({ token: Schema.NullOr(Schema.String) }),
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
