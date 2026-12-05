import { ResolveShare } from '@tamery/api/modules/shares/rpcs/resolve-share'
import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import {
  ShareHostNotFound,
  ShareHostPrivate,
  ShareUnavailable,
  ShareUnreachable,
} from '@tamery/shared/errors/shares'
import { OutputValues, RpcDefect } from '@tamery/shared/rpc'
import { SHARE_MAX_PAGES, ShareViewFields } from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  CertificateFilesUnreadable,
  ConnectionError,
  HostNotFound,
  MachineCredentialsUnsupported,
  PrivateHost,
  ShareError,
  TooManyDatabaseReads,
} from './errors'
import { RequestLog, WebOrigin } from './rpc/middleware'

const Uuid = Schema.String.check(Schema.isUUID())

const shareAccess = {
  id: Uuid,
  token: Schema.NullOr(
    Schema.String.check(Schema.isPattern(/^[\dA-Fa-f]{64}$/u))
  ),
}

export const CheckShare = Rpc.make('CheckShare', {
  defect: RpcDefect,
  error: Schema.Union([
    ConnectionError,
    ShareHostNotFound,
    ShareHostPrivate,
    ShareUnreachable,
  ]),
  payload: {
    ...ShareViewFields,
    dialect: Schema.Enum(Dialect),
    resourceId: Uuid,
  },
}).middleware(WebOrigin)

export const GetShareInfo = Rpc.make('GetShareInfo', {
  defect: RpcDefect,
  error: ShareError,
  payload: shareAccess,
  success: Schema.Struct({
    description: Schema.NullOr(Schema.String),
    filters: ResolveShare.successSchema.fields.view.fields.filters,
    name: Schema.String,
  }),
})

export const GetShareRows = Rpc.make('GetShareRows', {
  defect: RpcDefect,
  error: Schema.Union([ShareError, ShareUnavailable, TooManyDatabaseReads]),
  payload: {
    ...shareAccess,
    page: Schema.Number.check(
      Schema.isInt(),
      Schema.isBetween({ maximum: SHARE_MAX_PAGES, minimum: 1 })
    ),
  },
  success: Schema.Struct({
    columns: ShareViewFields.columns,
    fetchedAt: Schema.Date,
    hasMore: Schema.Boolean,
    orderBy: ShareViewFields.orderBy,
    refresh: Schema.Enum(ShareRefresh),
    rows: Schema.Array(OutputValues),
  }),
})

export const UnlockShare = Rpc.make('UnlockShare', {
  defect: RpcDefect,
  error: ShareError,
  payload: { id: Uuid, password: Schema.String.check(Schema.isNonEmpty()) },
  success: Schema.Struct({ token: Schema.NullOr(Schema.String) }),
})

export const SharesRpcs = RpcGroup.make(
  CheckShare,
  GetShareInfo,
  GetShareRows,
  UnlockShare
).middleware(RequestLog)

export const QueryRpcs = makeQueryRpcs(
  Schema.Union([
    CertificateFilesUnreadable,
    ConnectionError,
    HostNotFound,
    MachineCredentialsUnsupported,
    PrivateHost,
  ])
)
  .middleware(WebOrigin)
  .middleware(RequestLog)

export const ProxyRpcs = QueryRpcs.merge(SharesRpcs)
