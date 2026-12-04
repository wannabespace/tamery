import {
  AiBudgetSpent,
  NoAiProvider,
  PaidCallsBusy,
} from '@tamery/shared/errors/billing'
import {
  BadRequest,
  Forbidden,
  TooManyRequests,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import type { Duration } from 'effect'
import { Context, Schema } from 'effect'
import { RpcMiddleware } from 'effect/rpc'

import type {
  AiAccess,
  CurrentSession,
  MaybeSession,
  Payer,
  RequestInfo,
} from './context'
import type { Permission, permissions } from './permissions'

/** WARN(contract): Declares `BadRequest` for `redactedNdjson`, which answers a payload that fails to decode with it. */
export class RequestLog extends RpcMiddleware.Service<
  RequestLog,
  { provides: RequestInfo }
>()('rpc/RequestLog', { error: BadRequest }) {}

export class Auth extends RpcMiddleware.Service<
  Auth,
  { provides: CurrentSession; requires: RequestInfo }
>()('rpc/Auth', { error: Unauthorized }) {}

export class OptionalAuth extends RpcMiddleware.Service<
  OptionalAuth,
  { provides: MaybeSession; requires: RequestInfo }
>()('rpc/OptionalAuth') {}

type PermissionsService = typeof permissions.Tag.Identifier

export class Permissions extends RpcMiddleware.Service<
  Permissions,
  {
    provides: AiAccess | CurrentSession | PermissionsService
    requires: RequestInfo
  }
>()('rpc/Permissions', {
  error: Schema.Union([Unauthorized, MissingPermission]),
}) {}

/** WARN(contract): Use after `AiPermissions`, never `Permissions`: `Permissions` reads no AI providers, so Tamery always pays. */
export class AiPermissions extends RpcMiddleware.Service<
  AiPermissions,
  {
    provides: AiAccess | CurrentSession | PermissionsService
    requires: RequestInfo
  }
>()('rpc/AiPermissions', {
  error: Schema.Union([Unauthorized, MissingPermission]),
}) {}

export class PaidAi extends RpcMiddleware.Service<
  PaidAi,
  { provides: Payer; requires: AiAccess | CurrentSession }
>()('rpc/PaidAi', {
  error: Schema.Union([AiBudgetSpent, NoAiProvider, PaidCallsBusy]),
}) {}

export class ProxySecret extends RpcMiddleware.Service<
  ProxySecret,
  { requires: RequestInfo }
>()('shares/ProxySecret', { error: Forbidden }) {}

/** WARN(race): Checked by `Permissions`/`AiPermissions` before `PaidAi` runs, so a refused call never takes a paid slot. */
export class RequiredPermission extends Context.Service<
  RequiredPermission,
  Permission
>()('rpc/RequiredPermission') {}

/** WARN(security): Logged payloads reach the alert emails, so only rpcs whose input holds no secrets set it. */
export const LogPayload = Context.Reference<boolean>('rpc/LogPayload', {
  defaultValue: () => false,
})

export class RateLimit extends Context.Service<
  RateLimit,
  {
    readonly key: string
    readonly limit: number
    readonly window: Duration.Input
  }
>()('rpc/RateLimit') {}

export class IpRateLimit extends RpcMiddleware.Service<
  IpRateLimit,
  { requires: RequestInfo }
>()('rpc/IpRateLimit', { error: TooManyRequests }) {}

/** WARN(race): Add it before `Auth`/`Permissions`/`AiPermissions` and after `PaidAi`, so a limited or refused call never takes a paid slot. */
export class UserRateLimit extends RpcMiddleware.Service<
  UserRateLimit,
  { requires: CurrentSession }
>()('rpc/UserRateLimit', { error: TooManyRequests }) {}
