import {
  AiAccess,
  CurrentSession,
  MaybeSession,
  Payer,
  RequestInfo,
} from '@tamery/api-contract/context'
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
} from '@tamery/api-contract/middleware'
import { getPermissions } from '@tamery/shared/billing/permissions'
import type { Permissions as PermissionRules } from '@tamery/shared/billing/permissions'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import {
  Forbidden,
  Unauthorized,
  errorStatus,
} from '@tamery/shared/errors/http'
import type { MissingPermission } from '@tamery/shared/errors/permissions'
import { httpRequestHeaders } from '@tamery/shared/rpc/server'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { Cause, Context, Effect, Exit, Layer, Option, Redacted } from 'effect'
import type { RpcMiddleware } from 'effect/rpc'
import { createPermix } from 'permix'
import { UAParser } from 'ua-parser-js'

import { auth } from '~/auth/auth'
import { SessionActivity } from '~/auth/session-activity'
import { AiProviders, Credits, Subscriptions } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'
import { PostHog } from '~/platform/posthog'
import { safeEqual } from '~/platform/safe-equal'
import { permissions, requirePermission } from '~/rpc/permissions'

import { isDesktopOutdated } from './context'
import { ipRateLimitLayer, userRateLimitLayer } from './rate-limit'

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

type RpcLogInfo = Record<string, unknown> & {
  rpc: string
  status: number
  userId?: string
}

const rpcLog = Effect.gen(function* makeRpcLog() {
  const emails = yield* Emails
  const background = yield* BackgroundWork
  const posthog = yield* PostHog
  return Effect.fnUntraced(function* log(logInfo: RpcLogInfo, error: unknown) {
    if (logInfo.status < 500) {
      return yield* Effect.logInfo('rpc').pipe(Effect.annotateLogs(logInfo))
    }
    posthog?.captureException(error, {
      distinctId: logInfo.userId,
      properties: { rpc: logInfo.rpc, status: logInfo.status },
    })
    yield* background.fork(
      emails.alert({
        service: 'API',
        subject: `${logInfo.status} ${logInfo.rpc}`,
        text: JSON.stringify(logInfo, null, 2),
      })
    )
    return yield* Effect.logError('rpc').pipe(Effect.annotateLogs(logInfo))
  })
})

const requestLog = Layer.effect(
  RequestLog,
  Effect.gen(function* makeRequestLog() {
    const log = yield* rpcLog
    const config = yield* ApiConfig
    return (effect, { payload, rpc }) =>
      Effect.gen(function* logRequest() {
        const startTime = Date.now()
        const data: { userId?: string; [key: string]: unknown } = {}
        const span = yield* Effect.option(Effect.currentSpan)
        const requestHeaders = yield* httpRequestHeaders
        const ua = requestHeaders.get('User-Agent')
        const info = {
          clientIp: requestHeaders.get(CLIENT_IP_HEADER),
          headers: requestHeaders,
          isAppOutdated: isDesktopOutdated(
            requestHeaders,
            config.MIN_DESKTOP_VERSION
          ),
          isDesktop: requestHeaders.get('x-desktop') === 'true',
          log: (more: Record<string, unknown>) => Object.assign(data, more),
          userAgent: ua ? new UAParser(ua) : null,
        }
        if (Context.get(rpc.annotations, LogPayload)) {
          data.input = payload
        }
        return yield* effect.pipe(
          Effect.provideService(RequestInfo, info),
          Effect.onExit((exit) => {
            const status = exitStatus(exit)
            const error = Exit.isFailure(exit)
              ? Cause.squash(exit.cause)
              : undefined
            if (Exit.isFailure(exit) && status !== 499) {
              data.error = errorLogData(error)
            }
            return log(
              {
                duration: `${Date.now() - startTime}ms`,
                rpc: rpc._tag,
                status,
                ...(ua ? { userAgent: ua } : {}),
                ...sanitizeLogData(data),
              },
              error
            )
          }),
          // WARN(engine): Cloud Logging links a line to its trace only by this field; only lines inside the RPC carry it.
          Effect.annotateLogs(
            config.GOOGLE_CLOUD_PROJECT && Option.isSome(span)
              ? {
                  'logging.googleapis.com/trace': `projects/${config.GOOGLE_CLOUD_PROJECT}/traces/${span.value.traceId}`,
                }
              : {}
          )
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
    return (effect) =>
      Effect.gen(function* authenticate() {
        const session = yield* getSession()
        if (!session) {
          return yield* new Unauthorized()
        }
        const info = yield* RequestInfo
        info.log({ userId: session.user.id })
        void activity.touch(session.session.id, info.clientIp)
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
    const middleware: RpcMiddleware.RpcMiddleware<
      AiAccess | CurrentSession | typeof permissions.Tag.Identifier,
      MissingPermission | Unauthorized,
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
      }).pipe(Db.orDie)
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
      }).pipe(Db.orDie)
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
  proxySecretLayer,
  ipRateLimitLayer,
  userRateLimitLayer
)
