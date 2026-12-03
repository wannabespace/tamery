import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import type { TooManyRequests } from '@tamery/shared/errors/http'
import {
  Forbidden,
  Unauthorized,
  errorStatus,
} from '@tamery/shared/errors/http'
import type { MissingPermission } from '@tamery/shared/errors/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import type { Permissions as PermissionRules } from '@tamery/shared/permissions'
import {
  httpRequestHeaders,
  redactedNdjson,
  UNEXPECTED_DEFECT,
} from '@tamery/shared/rpc-server'
import { sanitizeLogData } from '@tamery/shared/sanitize-log'
import { Cause, Context, Effect, Exit, Layer, Redacted } from 'effect'
import { RateLimiter } from 'effect/persistence'
import type { RpcMiddleware } from 'effect/rpc'
import { RpcSerialization } from 'effect/rpc'
import { createPermix } from 'permix'
import { UAParser } from 'ua-parser-js'

import { auth } from '~/lib/auth'
import { Emails } from '~/lib/resend'
import { safeEqual } from '~/lib/safe-equal'
import { SessionActivity } from '~/lib/session-activity'
import { AiProviders, Credits, Subscriptions } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'

import {
  AiAccess,
  CurrentSession,
  MaybeSession,
  Payer,
  RequestInfo,
} from './context'
import {
  AiPermissions,
  Auth,
  OptionalAuth,
  PaidAi,
  Permissions,
  ProxySecret,
  LogPayload,
  RequestLog,
  RequiredPermission,
} from './middleware'
import { permissions, requirePermission } from './permissions'
import { consumeRateLimit } from './rate-limit'

// WARN(security): Every other procedure carries user input or secrets: connection strings, SQL, chat text, share passwords.
const errorLogData = (error: unknown) => ({
  cause: error instanceof Error ? error.cause : undefined,
  message: error instanceof Error ? error.message : String(error),
  stack: error instanceof Error ? error.stack : undefined,
  type: error instanceof Error ? error.constructor.name : typeof error,
})

const exitStatus = (exit: Exit.Exit<unknown, unknown>) => {
  if (Exit.isSuccess(exit)) {
    return 200
  }
  if (Cause.hasInterruptsOnly(exit.cause)) {
    return 499
  }
  const failure = Cause.findErrorOption(exit.cause)
  return failure._tag === 'Some' ? errorStatus(failure.value) : 500
}

const rpcLog = Effect.gen(function* makeRpcLog() {
  const emails = yield* Emails
  const background = yield* BackgroundWork
  return (status: number, logInfo: Record<string, unknown>) =>
    Effect.andThen(
      status >= 500
        ? background.fork(
            emails.alert({
              service: 'API',
              subject: `${status} ${String(logInfo.rpc)}`,
              text: JSON.stringify(logInfo, null, 2),
            })
          )
        : Effect.void,
      (status >= 500 ? Effect.logError : Effect.logInfo)('rpc').pipe(
        Effect.annotateLogs(logInfo)
      )
    )
})

export const rpcSerialization = Layer.effect(
  RpcSerialization.RpcSerialization,
  Effect.gen(function* makeRpcSerialization() {
    const log = yield* rpcLog
    const context = yield* Effect.context<never>()
    return redactedNdjson(({ defect, status, tag }) => {
      Effect.runForkWith(context)(
        log(status, {
          error: sanitizeLogData(errorLogData(defect)),
          rpc: tag ?? 'unknown',
          status,
        })
      )
    })
  })
)

const requestLog = Layer.effect(
  RequestLog,
  Effect.gen(function* makeRequestLog() {
    const log = yield* rpcLog
    const config = yield* ApiConfig
    const limiter = yield* RateLimiter.RateLimiter
    return (effect, { payload, rpc }) =>
      Effect.gen(function* logRequest() {
        const startTime = Date.now()
        const data: Record<string, unknown> = {}
        const requestHeaders = yield* httpRequestHeaders
        const ua = requestHeaders.get('User-Agent')
        const version = (
          requestHeaders.get('x-app-version') ||
          requestHeaders.get('x-desktop-version')
        )?.split('.')
        const isDesktop = requestHeaders.get('x-desktop') === 'true'
        const minor = Number(version?.[1])
        const info = {
          clientIp: requestHeaders.get(CLIENT_IP_HEADER),
          headers: requestHeaders,
          isAppOutdated:
            isDesktop &&
            !!config.MIN_DESKTOP_VERSION &&
            !!minor &&
            minor < config.MIN_DESKTOP_VERSION,
          isDesktop,
          log: (more: Record<string, unknown>) => Object.assign(data, more),
          userAgent: ua ? new UAParser(ua) : null,
        }
        if (Context.get(rpc.annotations, LogPayload)) {
          data.input = payload
        }
        return yield* consumeRateLimit(rpc.annotations, {
          ip: info.clientIp,
        }).pipe(
          Effect.provideService(RateLimiter.RateLimiter, limiter),
          Effect.andThen(effect),
          Effect.provideService(RequestInfo, info),
          Effect.onExit((exit) => {
            const status = exitStatus(exit)
            if (Exit.isFailure(exit) && status !== 499) {
              data.error = errorLogData(Cause.squash(exit.cause))
            }
            return log(status, {
              duration: `${Date.now() - startTime}ms`,
              rpc: rpc._tag,
              status,
              ...(ua ? { userAgent: ua } : {}),
              ...sanitizeLogData(data),
            })
          }),
          Effect.catchDefect(() => Effect.die(UNEXPECTED_DEFECT))
        )
      })
  })
)

const getSession = Effect.fn(function* getSession() {
  const { headers } = yield* RequestInfo
  return yield* Effect.promise(() => auth.api.getSession({ headers }))
})

const authLayer = Layer.effect(
  Auth,
  Effect.gen(function* makeAuth() {
    const activity = yield* SessionActivity
    const limiter = yield* RateLimiter.RateLimiter
    return (effect, { rpc }) =>
      Effect.gen(function* authenticate() {
        const session = yield* getSession()
        if (!session) {
          return yield* new Unauthorized()
        }
        const info = yield* RequestInfo
        info.log({ userId: session.user.id })
        void activity.touch(session.session.id, info.clientIp)
        yield* consumeRateLimit(rpc.annotations, {
          user: session.user.id,
        }).pipe(Effect.provideService(RateLimiter.RateLimiter, limiter))
        return yield* Effect.provideService(effect, CurrentSession, session)
      })
  })
)

const optionalAuthLayer = Layer.succeed(OptionalAuth, (effect) =>
  Effect.gen(function* optionalAuth() {
    const session = yield* getSession().pipe(
      Effect.catchCause(() => Effect.succeed(null))
    )
    if (session) {
      const info = yield* RequestInfo
      info.log({ userId: session.user.id })
    }
    return yield* Effect.provideService(effect, MaybeSession, {
      session: session?.session ?? null,
      user: session?.user ?? null,
    })
  })
)

const permissionsWith = (readsAiProviders: boolean) =>
  Effect.gen(function* makePermissions() {
    const subscriptions = yield* Subscriptions
    const aiProviders = yield* AiProviders
    const limiter = yield* RateLimiter.RateLimiter
    const middleware: RpcMiddleware.RpcMiddleware<
      AiAccess | CurrentSession | typeof permissions.Tag.Identifier,
      MissingPermission | TooManyRequests | Unauthorized,
      RequestInfo
    > = (effect, { rpc }) =>
      Effect.gen(function* permissionsHandler() {
        const session = yield* getSession()
        if (!session) {
          return yield* new Unauthorized()
        }
        const [subscription, providers] = yield* Effect.all(
          [
            subscriptions.get(session.user.id),
            readsAiProviders
              ? aiProviders.enabled(session.user.id)
              : Effect.succeed(null),
          ],
          { concurrency: 'unbounded' }
        )
        const info = yield* RequestInfo
        info.log({
          userId: session.user.id,
          ...(subscription && {
            subscriptionId: subscription.id,
            subscriptionStatus: subscription.status,
          }),
        })
        yield* consumeRateLimit(rpc.annotations, {
          user: session.user.id,
        }).pipe(Effect.provideService(RateLimiter.RateLimiter, limiter))
        const permix = createPermix<PermissionRules>(
          getPermissions({
            hasAiProvider: !!providers?.some(({ kind }) => kind !== 'tamery'),
            subscription,
          })
        )
        const required = Context.getOption(rpc.annotations, RequiredPermission)
        return yield* (
          required._tag === 'Some'
            ? Effect.andThen(requirePermission(required.value), effect)
            : effect
        ).pipe(
          Effect.provideService(permissions.Tag, permix),
          Effect.provideService(CurrentSession, session),
          Effect.provideService(AiAccess, {
            aiProviders: providers,
            permix,
            subscription,
          })
        )
      })
    return middleware
  })

const permissionsLayer = Layer.effect(Permissions, permissionsWith(false))

const aiPermissionsLayer = Layer.effect(AiPermissions, permissionsWith(true))

const paidAiLayer = Layer.effect(
  PaidAi,
  Effect.gen(function* makePaidAi() {
    const aiProviders = yield* AiProviders
    const credits = yield* Credits
    return (effect) =>
      Effect.gen(function* paidAi() {
        const access = yield* AiAccess
        const { user } = yield* CurrentSession
        const payer = yield* aiProviders.payFor({ ...access, user })
        if (!payer) {
          const offersCredits =
            !access.aiProviders ||
            (!!access.subscription &&
              access.aiProviders.some(({ kind }) => kind === 'tamery'))
          return yield* offersCredits ? new AiBudgetSpent() : new NoAiProvider()
        }
        const paid = Effect.provideService(effect, Payer, payer)
        // WARN(race): Only a Tamery-only procedure takes its paid slot here; a chat takes one per Tamery attempt (`AiPayer.answer`, `ChatTurn`), so busy Tamery never blocks others.
        return yield* access.aiProviders
          ? paid
          : credits.inPaidSlot(user.id, paid)
      })
  })
)

const proxySecretLayer = Layer.effect(
  ProxySecret,
  Effect.gen(function* makeProxySecret() {
    const { PROXY_SHARED_SECRET } = yield* ApiConfig
    return (effect) =>
      Effect.gen(function* checkProxySecret() {
        const { headers } = yield* RequestInfo
        if (
          !safeEqual(
            headers.get('x-proxy-token') ?? '',
            Redacted.value(PROXY_SHARED_SECRET)
          )
        ) {
          return yield* new Forbidden({ message: 'Invalid proxy token' })
        }
        return yield* effect
      })
  })
)

export const middlewareLayer = Layer.mergeAll(
  requestLog,
  authLayer,
  optionalAuthLayer,
  permissionsLayer,
  aiPermissionsLayer,
  paidAiLayer,
  proxySecretLayer
)
