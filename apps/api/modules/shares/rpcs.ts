import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import {
  FreeShareLimitReached,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
} from '@tamery/shared/errors/shares'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import {
  ShareAccessError,
  ShareSavePayload,
  ShareUnlockError,
} from '@tamery/shared/share'
import { Schema } from 'effect'
import { Rpc, RpcGroup, RpcMiddleware } from 'effect/rpc'
import { z } from 'zod'

import type { RequestInfo } from '../../rpc/context'
import { Auth, Permissions, RequestLog } from '../../rpc/middleware'
import type * as internal from './routers/internal'
import type * as shares from './routers/shares'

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

export const SharesRpcs = RpcGroup.make(
  Rpc.make('internal.proxy.resolveConnectionString', {
    error: Schema.Union([Forbidden, NotFound]),
    payload: ResolveConnectionStringPayload,
    success: Output<Handled<typeof internal.resolveConnectionString>>(),
  })
    .middleware(Auth)
    .middleware(ProxySecret),
  Rpc.make('internal.shares.report', {
    payload: SharesReportPayload,
    success: Output<Handled<typeof internal.report>>(),
  }).middleware(ProxySecret),
  Rpc.make('internal.shares.resolve', {
    error: Schema.Union([ShareAccessError, ShareUnlockError]),
    payload: SharesResolvePayload,
    success: Output<Handled<typeof internal.resolve>>(),
  }).middleware(ProxySecret),
  Rpc.make('shares.list', {
    success: Output<Handled<typeof shares.list>>(),
  }).middleware(Auth),
  Rpc.make('shares.remove', {
    payload: SharesRemovePayload,
    success: Output<Handled<typeof shares.remove>>(),
  }).middleware(Auth),
  Rpc.make('shares.save', {
    error: Schema.Union([
      FreeShareLimitReached,
      ShareNotSynced,
      ShareReadOnly,
      ShareTargetGone,
    ]),
    payload: ShareSavePayload,
    success: Output<Handled<typeof shares.save>>(),
  }).middleware(Permissions)
).middleware(RequestLog)
