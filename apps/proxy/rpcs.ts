import { makeQueryRpcs } from '@tamery/query-proxy/rpcs'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { SHARE_MAX_PAGES, ShareViewFields } from '@tamery/shared/share'
import { Schema } from 'effect'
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
  Rpc.make('shares.check', {
    error: Schema.Union([ConnectionError, ShareHostPrivate, ShareUnreachable]),
    payload: SharesCheckPayload,
  }).middleware(WebOrigin),
  Rpc.make('shares.info', {
    error: ShareError,
    payload: SharesAccessPayload,
    success: Output<Handled<typeof shares.info>>(),
  }),
  Rpc.make('shares.rows', {
    error: Schema.Union([ShareError, ShareUnavailable, TooManyDatabaseReads]),
    payload: SharesRowsPayload,
    success: Output<Handled<typeof shares.rows>>(),
  }),
  Rpc.make('shares.unlock', {
    error: ShareError,
    payload: SharesUnlockPayload,
    success: Output<Handled<typeof shares.unlock>>(),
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
