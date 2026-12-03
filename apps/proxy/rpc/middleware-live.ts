import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { errorStatus, Unauthorized } from '@tamery/shared/errors/http'
import { isDevelopmentOrigin, ORIGINS } from '@tamery/shared/origins'
import {
  httpRequestHeaders,
  redactedNdjson,
  UNEXPECTED_DEFECT,
} from '@tamery/shared/rpc-server'
import { sanitizeLogData } from '@tamery/shared/sanitize-log'
import { Cause, Effect, Exit, Layer, Predicate } from 'effect'
import { RpcSerialization } from 'effect/rpc'

import { nodeEnv } from '~/env'

import { QueryRpcs } from '../rpcs'
import { RequestInfo } from './context'
import { RequestLog, WebOrigin } from './middleware'

export const isWebOrigin = (origin: string) =>
  origin === ORIGINS.web ||
  (nodeEnv === 'development' && isDevelopmentOrigin(origin))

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

export const errorLogData = (error: unknown) => ({
  cause: error instanceof Error ? error.cause : undefined,
  message: error instanceof Error ? error.message : String(error),
  stack: error instanceof Error ? error.stack : undefined,
  type: error instanceof Error ? error.constructor.name : typeof error,
})

export const rpcSerialization = Layer.effect(
  RpcSerialization.RpcSerialization,
  Effect.map(Effect.context<never>(), (context) =>
    redactedNdjson(({ defect, status, tag }) => {
      Effect.runForkWith(context)(
        Effect.logError('rpc').pipe(
          Effect.annotateLogs({
            error: sanitizeLogData(errorLogData(defect)),
            rpc: tag ?? 'unknown',
            status,
          })
        )
      )
    })
  )
)

const requestLog = Layer.succeed(RequestLog, (effect, { rpc }) =>
  Effect.gen(function* logRequest() {
    const startTime = Date.now()
    const data: Record<string, unknown> = {}
    const requestHeaders = yield* httpRequestHeaders
    const userAgent = requestHeaders.get('User-Agent')
    const version = requestHeaders.get('x-desktop-version')
    return yield* effect.pipe(
      Effect.provideService(RequestInfo, {
        clientIp: requestHeaders.get(CLIENT_IP_HEADER),
        headers: requestHeaders,
        log: (more) => Object.assign(data, more),
      }),
      Effect.onExit((exit) => {
        const status = exitStatus(exit)
        const failure =
          Exit.isFailure(exit) && status !== 499
            ? Cause.squash(exit.cause)
            : null
        // WARN(security): A query's failure quotes the statement the window sent, safe storage values filled in, so its log keeps the status and tag alone.
        const failureLog = QueryRpcs.requests.has(rpc._tag)
          ? {
              tag: Predicate.hasProperty(failure, '_tag') ? failure._tag : null,
            }
          : { error: errorLogData(failure) }
        return (status >= 400 ? Effect.logError : Effect.logInfo)('rpc').pipe(
          Effect.annotateLogs({
            duration: `${Date.now() - startTime}ms`,
            rpc: rpc._tag,
            status,
            ...(version ? { version } : {}),
            ...(userAgent ? { userAgent } : {}),
            ...sanitizeLogData(data),
            ...(failure ? failureLog : {}),
          })
        )
      }),
      Effect.catchDefect(() => Effect.die(UNEXPECTED_DEFECT))
    )
  })
)

const webOrigin = Layer.succeed(WebOrigin, (effect) =>
  Effect.gen(function* checkOrigin() {
    const { headers } = yield* RequestInfo
    // WARN(security): CORS only hides the answer, so a form on any `*.tamery.app` page, the share site included, still posts with the cookie.
    const origin = headers.get('origin')
    if (origin && headers.has('cookie') && !isWebOrigin(origin)) {
      return yield* new Unauthorized()
    }
    return yield* effect
  })
)

export const middlewareLayer = Layer.mergeAll(requestLog, webOrigin)
