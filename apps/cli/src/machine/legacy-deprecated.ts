import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { createORPCErrorConstructorMap } from '@orpc/contract'
import type { WithEffectContext } from '@orpc/effect'
import { ORPCError, os, RPCSerializer } from '@orpc/server'
import type { RouterClient } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import {
  deprecatedRoundingJsonCast,
  MysqlJsonCast,
} from '@tamery/connection/dialects/mysql/deprecated-json-cast'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { SSH_TUNNEL_ERROR } from '@tamery/connection/ssh/params'
import {
  legacyQueryPayloads,
  legacyQueryResult,
} from '@tamery/query-proxy/rpcs'
import { base64ToBytes, bytesToBase64 } from '@tamery/shared/crypto/base64'
import { Dialect } from '@tamery/shared/enums/connection-type'
import {
  machineHostKey,
  machineNeedsSecrets,
  machineUnconfirmed,
} from '@tamery/shared/machine'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Context as EffectContext, Effect, Schema } from 'effect'
import { Headers, HttpServerRequest } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'
import type { RpcGroup } from 'effect/rpc'

import { BrowserId } from './middleware'
import { pairings } from './pairings'
import {
  GreetMachine,
  KeepFoundPassword,
  MachineRpcs,
  PairBrowser,
  SaveSecrets,
  TrustHostKey,
} from './rpcs'

const pairErrors = {
  DECLINED: {
    message:
      'The machine did not allow this browser: it was declined, or nobody answered within 2 minutes. Click Connect again and allow it on that computer.',
  },
  NOT_ATTESTED: {
    message:
      'The machine could not confirm its account with Tamery. Check that it is online and signed in, then pair again.',
  },
  OTHER_ACCOUNT: {
    message:
      'This machine is signed in to another Tamery account. Sign in to that one here, or run `tamery logout` and `tamery machine` on that computer.',
  },
}

const queryErrors = {
  BAD_REQUEST: {},
  NEEDS_SECRETS: {
    data: machineNeedsSecrets,
    message: 'Enter the missing connection details to run it on the machine.',
  },
  NOT_FOUND: { message: 'This connection is not in your account.' },
  UNCONFIRMED: {
    data: machineUnconfirmed,
    message:
      'This connection opens a file or signs in with credentials from this computer, and nobody allowed these settings on the machine yet. Allow them to run it there.',
  },
  UNKNOWN_HOST_KEY: {
    data: machineHostKey,
    message: `${SSH_TUNNEL_ERROR}The machine's computer doesn't know this SSH host's key. Trust it when Tamery asks, or connect to it once with ssh on that computer.`,
  },
}

const legacyErrors = createORPCErrorConstructorMap({
  ...pairErrors,
  ...queryErrors,
})

const encodeDriverError = Schema.encodeSync(DriverErrorSchema)

type MachineRpc = RpcGroup.Rpcs<typeof MachineRpcs>

type Handlers = Rpc.ToHandler<MachineRpc>

type Failure = Rpc.Error<MachineRpc>

// WARN(contract): Old apps read these codes and data; a query's `DriverError` rides in `INTERNAL_SERVER_ERROR` data, any other failure answers its message.
const toLegacyError = (failure: Failure) => {
  switch (failure._tag) {
    case 'BadRequest': {
      return legacyErrors.BAD_REQUEST({ message: failure.message })
    }
    case 'DriverFailed': {
      return new ORPCError('INTERNAL_SERVER_ERROR', {
        data: encodeDriverError(failure.failure),
        message: failure.message,
      })
    }
    case 'NeedsSecrets': {
      return legacyErrors.NEEDS_SECRETS({
        data: { connectionId: failure.connectionId, fields: failure.fields },
      })
    }
    case 'NotAttested': {
      return legacyErrors.NOT_ATTESTED()
    }
    case 'NotFound': {
      return legacyErrors.NOT_FOUND()
    }
    case 'OtherAccount': {
      return legacyErrors.OTHER_ACCOUNT()
    }
    case 'PairingDeclined': {
      return legacyErrors.DECLINED()
    }
    case 'Unconfirmed': {
      return legacyErrors.UNCONFIRMED({
        data: { connectionId: failure.connectionId },
      })
    }
    case 'UnknownHostKey': {
      return legacyErrors.UNKNOWN_HOST_KEY({ data: failure.hostKey })
    }
    default: {
      return failure
    }
  }
}

const base = os.$context<
  { authorization: string | null } & WithEffectContext<Handlers>
>()

const authed = base
  .errors({
    UNAUTHORIZED: { message: 'This browser is not paired with the machine.' },
  })
  .use(({ context, errors, next }) => {
    const browser = pairings.authenticate(context.authorization)
    // WARN(security): A teammate's browser never reaches the old calls, which skip the teammate checks.
    if (!browser || browser.teammate) {
      throw errors.UNAUTHORIZED()
    }
    return next({
      context: {
        'effect/context': EffectContext.add(
          context['effect/context'],
          BrowserId,
          browser.id
        ),
      },
    })
  })

const legacyCall = () => ({
  client: new Rpc.ServerClient(0),
  headers: Headers.empty,
  remoteParentSpan: undefined,
  requestId: RpcMessage.RequestId(0),
})

type LegacyQueryPayloads = ReturnType<typeof legacyQueryPayloads>

const QUERY_TAGS = {
  beginTransaction: 'BeginTransaction',
  cancel: 'CancelQuery',
  commitTransaction: 'CommitTransaction',
  execute: 'ExecuteQuery',
  executeTransaction: 'ExecuteTransactionQuery',
  openSession: 'OpenSession',
  rollbackTransaction: 'RollbackTransaction',
  transactionStatus: 'GetTransactionStatus',
} as const satisfies Record<keyof LegacyQueryPayloads, string>

const queryProcedure = <Method extends keyof LegacyQueryPayloads>(
  dialect: Dialect,
  method: Method
) =>
  authed
    .errors(queryErrors)
    .input(legacyQueryPayloads(dialect)[method])
    .effect(function* query({ input }) {
      // WARN(cast): The tag is picked per method, so `accessHandler` cannot name its one handler; `toLayer` registers every one.
      const handler = yield* MachineRpcs.accessHandler(
        QUERY_TAGS[method]
      ) as unknown as Effect.Effect<
        (
          payload: typeof input,
          options: ReturnType<typeof legacyCall>
        ) => Effect.Effect<unknown, Failure>,
        never,
        Handlers
      >
      return yield* handler(input, legacyCall()).pipe(
        Effect.provideService(MysqlJsonCast, deprecatedRoundingJsonCast),
        Effect.map((output) =>
          method === 'execute' || method === 'executeTransaction'
            ? legacyQueryResult(
                output as Parameters<typeof legacyQueryResult>[0],
                dialect
              )
            : output
        ),
        Effect.mapError(toLegacyError)
      )
    })

const dialectProcedures = (dialect: Dialect) =>
  ({
    beginTransaction: queryProcedure(dialect, 'beginTransaction'),
    cancel: queryProcedure(dialect, 'cancel'),
    commitTransaction: queryProcedure(dialect, 'commitTransaction'),
    execute: queryProcedure(dialect, 'execute'),
    executeTransaction: queryProcedure(dialect, 'executeTransaction'),
    openSession: queryProcedure(dialect, 'openSession'),
    rollbackTransaction: queryProcedure(dialect, 'rollbackTransaction'),
    transactionStatus: queryProcedure(dialect, 'transactionStatus'),
  }) satisfies Record<keyof LegacyQueryPayloads, unknown>

const legacyRouter = {
  localDatabases: {
    find: authed.effect(function* find() {
      const handler = yield* MachineRpcs.accessHandler('FindLocalDatabases')
      return yield* handler(undefined, legacyCall()).pipe(
        Effect.mapError(toLegacyError)
      )
    }),
    keepPassword: authed
      .errors({ NOT_FOUND: queryErrors.NOT_FOUND })
      .input(KeepFoundPassword.payloadSchema)
      .effect(function* keepPassword({ input }) {
        const handler = yield* MachineRpcs.accessHandler('KeepFoundPassword')
        return yield* handler(input, legacyCall()).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
  },
  localSkills: {
    list: authed.effect(function* list() {
      const handler = yield* MachineRpcs.accessHandler('ListLocalSkills')
      return yield* handler(undefined, legacyCall()).pipe(
        Effect.mapError(toLegacyError)
      )
    }),
  },
  machine: {
    hello: base.input(GreetMachine.payloadSchema).effect(function* hello({
      input,
    }) {
      const handler = yield* MachineRpcs.accessHandler('GreetMachine')
      return yield* handler(input, legacyCall()).pipe(
        Effect.mapError(toLegacyError)
      )
    }),
    pair: base
      .errors(pairErrors)
      .input(PairBrowser.payloadSchema)
      .effect(function* pair({ input }) {
        const handler = yield* MachineRpcs.accessHandler('PairBrowser')
        return yield* handler(input, legacyCall()).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    saveSecrets: authed
      .errors({ NOT_FOUND: queryErrors.NOT_FOUND })
      .input(SaveSecrets.payloadSchema)
      .effect(function* saveSecrets({ input }) {
        const handler = yield* MachineRpcs.accessHandler('SaveSecrets')
        return yield* handler(input, legacyCall()).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    trustHostKey: authed
      .input(TrustHostKey.payloadSchema)
      .effect(function* trustHostKey({ input }) {
        const handler = yield* MachineRpcs.accessHandler('TrustHostKey')
        return yield* handler(input, legacyCall()).pipe(
          Effect.mapError(toLegacyError)
        )
      }),
    unpair: authed.effect(function* unpair() {
      const handler = yield* MachineRpcs.accessHandler('UnpairBrowser')
      return yield* handler(undefined, legacyCall()).pipe(
        Effect.mapError(toLegacyError)
      )
    }),
  },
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
}

export type LegacyMachineRouter = RouterClient<typeof legacyRouter>

const handler = new RPCHandler(legacyRouter, {
  interceptors: [
    async ({ next }) => {
      try {
        return await next()
      } catch (error) {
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
  // WARN(contract): Old apps send and read bytes as base64 through this serializer.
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

/** WARN(contract): Serves app and desktop versions from before Effect RPC; new procedures go to `RPC_PATH` only. */
export const handleLegacyRpc = async (
  request: Request,
  handlers: EffectContext.Context<Handlers>
) => {
  const { matched, response } = await handler.handle(request, {
    context: {
      authorization: request.headers.get('authorization'),
      'effect/context': EffectContext.add(
        handlers,
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(request)
      ),
    },
    prefix: '/rpc',
  })
  return matched ? response : new Response('Not found', { status: 404 })
}
