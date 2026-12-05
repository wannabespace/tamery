import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import type { WithEffectContext } from '@orpc/effect'
import { ORPCError, os, RPCSerializer } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { toORPCError } from '@tamery/api-contract/legacy-errors-deprecated'
import {
  deprecatedRoundingJsonCast,
  MysqlJsonCast,
} from '@tamery/connection/dialects/mysql/deprecated-json-cast'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import {
  legacyQueryPayloads,
  legacyQueryResult,
  legacyRows,
} from '@tamery/query-proxy/rpcs'
import {
  CLIENT_IP_HEADER,
  SESSION_NOT_FOUND_MESSAGE,
} from '@tamery/shared/constants'
import { base64ToBytes, bytesToBase64 } from '@tamery/shared/crypto/base64'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { errorStatus } from '@tamery/shared/errors/http'
import { ShareUnreachable } from '@tamery/shared/errors/shares'
import {
  redactSecrets,
  sanitizeLogData,
} from '@tamery/shared/telemetry/sanitize-log'
import { toError } from '@tamery/shared/utils'
import type { Layer } from 'effect'
import { Context, Effect, Predicate, Schema } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'
import type { RpcGroup } from 'effect/rpc'

import { ApiClient } from './api-client'
import { PrivateHost } from './errors'
import type { proxyHandlers } from './handlers'
import { RequestInfo } from './rpc/context'
import { errorLogData, isWebOrigin } from './rpc/middleware-live'
import {
  CheckShare,
  GetShareInfo,
  GetShareRows,
  ProxyRpcs,
  UnlockShare,
} from './rpcs'

type Handlers = Layer.Success<typeof proxyHandlers> | ApiClient

type Log = (data: Record<string, unknown>) => void

// WARN(cast): Proxy handlers never answer with a `Deferred`, which the type of `accessHandler` allows.
type QueryResult = Parameters<typeof legacyQueryResult>[0]

export const legacyCall = {
  client: new Rpc.ServerClient(0),
  headers: Headers.empty,
  remoteParentSpan: undefined,
  requestId: RpcMessage.RequestId(0),
}

const encodeDriverError = Schema.encodeSync(DriverErrorSchema)

// WARN(contract): Old apps decode a query's `DriverError` from `INTERNAL_SERVER_ERROR` data; any other failure answers its legacy code.
const toLegacyError = (failure: Rpc.Error<RpcGroup.Rpcs<typeof ProxyRpcs>>) => {
  if (failure._tag === 'DriverFailed') {
    return new ORPCError('INTERNAL_SERVER_ERROR', {
      data: encodeDriverError(failure.failure),
      message: failure.message,
    })
  }
  // WARN(contract): Old apps got a host that does not resolve as `PrivateHost`'s 403 and a share on one as `ShareUnreachable`; the cause keeps the real failure for the log.
  let legacy: unknown = failure
  if (failure._tag === 'HostNotFound') {
    legacy = new PrivateHost({ message: failure.message })
  } else if (failure._tag === 'ShareHostNotFound') {
    legacy = new ShareUnreachable({ message: failure.message })
  }
  const error = toORPCError(legacy)
  return error ? Object.assign(error, { cause: failure }) : failure
}

const base = os.$context<
  { headers: globalThis.Headers; log: Log } & WithEffectContext<
    Handlers | RequestInfo
  >
>()

const webOrigin = base
  .errors({ UNAUTHORIZED: { message: SESSION_NOT_FOUND_MESSAGE } })
  .use(({ context, errors, next }) => {
    const origin = context.headers.get('origin')
    if (origin && context.headers.has('cookie') && !isWebOrigin(origin)) {
      throw errors.UNAUTHORIZED()
    }
    return next()
  })

const dialectProcedures = (dialect: Dialect) => {
  const payloads = legacyQueryPayloads(dialect)
  return {
    beginTransaction: webOrigin
      .input(payloads.beginTransaction)
      .effect(function* beginTransaction({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('BeginTransaction')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    cancel: webOrigin.input(payloads.cancel).effect(function* cancel({
      input,
    }) {
      const handler = yield* ProxyRpcs.accessHandler('CancelQuery')
      return yield* handler(input, legacyCall).pipe(
        Effect.mapError(toLegacyError)
      )
    }),
    commitTransaction: webOrigin
      .input(payloads.commitTransaction)
      .effect(function* commitTransaction({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('CommitTransaction')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    execute: webOrigin.input(payloads.execute).effect(function* execute({
      input,
    }) {
      const handler = yield* ProxyRpcs.accessHandler('ExecuteQuery')
      return yield* handler(input, legacyCall).pipe(
        Effect.provideService(MysqlJsonCast, deprecatedRoundingJsonCast),
        Effect.map((output) =>
          legacyQueryResult(output as QueryResult, dialect)
        ),
        Effect.mapError(toLegacyError)
      )
    }),
    executeTransaction: webOrigin
      .input(payloads.executeTransaction)
      .effect(function* executeTransaction({ input }) {
        const handler = yield* ProxyRpcs.accessHandler(
          'ExecuteTransactionQuery'
        )
        return yield* handler(input, legacyCall).pipe(
          Effect.provideService(MysqlJsonCast, deprecatedRoundingJsonCast),
          Effect.map((output) =>
            legacyQueryResult(output as QueryResult, dialect)
          ),
          Effect.mapError(toLegacyError)
        )
      }),
    openSession: webOrigin
      .input(payloads.openSession)
      .effect(function* openSession({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('OpenSession')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    rollbackTransaction: webOrigin
      .input(payloads.rollbackTransaction)
      .effect(function* rollbackTransaction({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('RollbackTransaction')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    transactionStatus: webOrigin
      .input(payloads.transactionStatus)
      .effect(function* transactionStatus({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('GetTransactionStatus')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
  } satisfies Record<keyof typeof payloads, unknown>
}

// WARN(contract): Old share sites read `definedError`, which oRPC sets only for a code the procedure declares.
const legacyRouter = {
  query: {
    clickhouse: dialectProcedures(Dialect.ClickHouse),
    duckdb: dialectProcedures(Dialect.DuckDB),
    mongodb: dialectProcedures(Dialect.MongoDB),
    mssql: dialectProcedures(Dialect.MSSQL),
    mysql: dialectProcedures(Dialect.MySQL),
    oracle: dialectProcedures(Dialect.Oracle),
    postgres: dialectProcedures(Dialect.Postgres),
    sqlite: dialectProcedures(Dialect.SQLite),
  } satisfies Record<Dialect, unknown>,
  shares: {
    check: webOrigin
      .errors({ PRIVATE_HOST: {}, UNREACHABLE: {} })
      .input(CheckShare.payloadSchema)
      .effect(function* check({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('CheckShare')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    info: base
      .errors({ LOCKED: {}, NOT_FOUND: {} })
      .input(GetShareInfo.payloadSchema)
      .effect(function* info({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('GetShareInfo')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    rows: base
      .errors({ LOCKED: {}, NOT_FOUND: {}, UNAVAILABLE: {} })
      .input(GetShareRows.payloadSchema)
      .effect(function* rows({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('GetShareRows')
        const api = yield* ApiClient
        return yield* Effect.all(
          [
            handler(input, legacyCall).pipe(
              Effect.provideService(MysqlJsonCast, deprecatedRoundingJsonCast)
            ),
            api.resolveShare({
              id: input.id,
              token: input.token,
              unlock: null,
            }),
          ],
          { concurrency: 2 }
        ).pipe(
          Effect.map(([output, { dialect }]) => {
            const share = output as typeof GetShareRows.successSchema.Type
            return { ...share, rows: legacyRows(share.rows, dialect) }
          }),
          Effect.mapError(toLegacyError)
        )
      }),
    unlock: base
      .errors({ NOT_FOUND: {}, TOO_MANY_ATTEMPTS: {}, WRONG_PASSWORD: {} })
      .input(UnlockShare.payloadSchema)
      .effect(function* unlock({ input }) {
        const handler = yield* ProxyRpcs.accessHandler('UnlockShare')
        return yield* handler(input, legacyCall).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
  },
}

const handler = new RPCHandler(legacyRouter, {
  interceptors: [
    async ({ context, next }) => {
      try {
        return await next()
      } catch (error) {
        const failure = error instanceof ORPCError ? error.cause : undefined
        context.log({
          code: error instanceof ORPCError ? error.code : undefined,
          error: errorLogData(error),
          ...(Predicate.hasProperty(failure, '_tag')
            ? { status: errorStatus(failure), tag: failure._tag }
            : {}),
        })
        if (error instanceof ORPCError) {
          throw error
        }
        throw new ORPCError('INTERNAL_SERVER_ERROR', {
          cause: error,
          message: redactSecrets(toError(error).message),
        })
      }
    },
  ],
  // WARN(contract): Old apps and share sites send and read bytes as base64 through this serializer.
  serializer: new RPCSerializer({
    handlers: {
      bytes: {
        condition: (value) => value instanceof Uint8Array,
        deserialize: (serialized) => {
          if (typeof serialized !== 'string') {
            throw new TypeError('Expected base64 bytes')
          }
          return base64ToBytes(serialized)
        },
        isTerminal: true,
        serialize: bytesToBase64,
      },
    },
  }),
})

/** WARN(contract): Serves app and share versions from before Effect RPC; new procedures go to `RPC_PATH` only. */
export const handleLegacyRpc = async (
  request: Request,
  handlers: Context.Context<Handlers>
) => {
  const startTime = Date.now()
  const data: Record<string, unknown> = {}
  const log: Log = (more) => Object.assign(data, more)
  const { matched, response } = await handler.handle(request, {
    context: {
      'effect/context': Context.add(handlers, RequestInfo, {
        clientIp: request.headers.get(CLIENT_IP_HEADER),
        headers: request.headers,
        log,
      }),
      headers: request.headers,
      log,
    },
    prefix: '/rpc',
  })
  if (!matched) {
    return new Response('404 Not Found', { status: 404 })
  }
  const { status } = response
  const path = new URL(request.url).pathname
  const { error, ...logged } = data
  Effect.runForkWith(handlers)(
    (status >= 400 ? Effect.logError : Effect.logInfo)('request').pipe(
      Effect.annotateLogs(
        sanitizeLogData({
          duration: `${Date.now() - startTime}ms`,
          path,
          status,
          version: request.headers.get('x-desktop-version') ?? undefined,
          userAgent: request.headers.get('User-Agent') ?? undefined,
          ...logged,
          // WARN(security): A query's failure quotes the statement the window sent, safe storage values filled in, so its log keeps the status and code alone.
          ...(path.startsWith('/rpc/query/') ? {} : { error }),
        })
      )
    )
  )
  return response
}
