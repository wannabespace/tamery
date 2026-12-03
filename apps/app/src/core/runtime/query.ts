import type { DriverError } from '@tamery/connection/errors/errors'
import { isDriverError } from '@tamery/connection/errors/errors'
import { resourceConnectionString } from '@tamery/connection/utils'
import { isConnectionError } from '@tamery/shared/connections'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { omit, toError } from '@tamery/shared/utils'
import {
  Cause,
  Deferred,
  Duration,
  Effect,
  Exit,
  Redacted,
  Schedule,
} from 'effect'
import type { Transaction } from 'kysely'
import { createStore } from 'seitu'
import { toast } from 'sonner'
import type { z } from 'zod'

import { getCollections } from '~/core/collections'
import type { Connection, ConnectionResource } from '~/core/connection/sync'
import { getConnectionStringToShow } from '~/core/connection/utils'
import { failedAttempt } from '~/lib/failed-attempt'

import { dialects } from './dialects'
import type { MongoDatabase } from './dialects/mongodb'
import type { DialectOptions } from './dialects/transport'
import { logQuery } from './log'
import { watchForSlowQuery } from './slow-queries'

export const connectionToQueryParams = Effect.fn(
  function* connectionToQueryParams(connection: Connection) {
    const { connectionStringsCollection } = getCollections()
    return {
      connectionId: connection.id,
      connectionString: Redacted.value(
        yield* connectionStringsCollection.utils.decrypt(connection.id)
      ),
      dialect: getDialect(connection.type),
    } satisfies QueryParams
  }
)

export const connectionResourceToQueryParams = Effect.fn(
  function* connectionResourceToQueryParams(
    connectionResource: ConnectionResource
  ) {
    const { connectionsCollection, connectionStringsCollection } =
      getCollections()
    const connection = connectionsCollection.get(
      connectionResource.connectionId
    )

    if (!connection) {
      return yield* Effect.fail(
        new Error(
          `Connection not found for connection resource "${connectionResource.id}"`
        )
      )
    }

    return {
      connectionString: resourceConnectionString(
        Redacted.value(
          yield* connectionStringsCollection.utils.decrypt(connection.id)
        ),
        connectionResource.name
      ),
      dialect: getDialect(connection.type),
      log: ({ query, values }) =>
        logQuery({ query, resourceId: connectionResource.id, values }),
      resourceId: connectionResource.id,
    } satisfies QueryParams
  }
)

export interface QueryParams extends DialectOptions {
  dialect: Dialect
}

const getDatabase = ({ dialect, ...options }: QueryParams) =>
  dialects[dialect](options)

export const transaction = (queryParams: QueryParams) =>
  getDatabase(queryParams).transaction()

export const MAX_RECONNECTION_ATTEMPTS = 5
const RECONNECTION_DELAY = Duration.seconds(3)

export type QueryError = DriverError | Error

export const reconnecting = createStore<
  Record<
    string,
    {
      done: Deferred.Deferred<undefined, QueryError>
      resourceId?: string
      attempt: number
    }
  >
>({})

type Output<T> = T extends z.ZodType ? z.output<T> : unknown

const withCallStack = (error: QueryError, callSite: Error) => {
  if (!error.stack?.includes('\n    at ')) {
    error.stack = `${error.name}: ${error.message}\n${(callSite.stack ?? '').split('\n').slice(1).join('\n')}`
  }
  return error
}

export const createQuery = <T extends z.ZodType = z.ZodType<unknown>>(options: {
  type?: T
  query: {
    [D in Dialect]: (
      dialect: ReturnType<(typeof dialects)[D]>
    ) => Promise<T extends z.ZodType ? z.input<T> : unknown>
  }
}) => {
  const runWith = <E, R>(
    getQueryParams: Effect.Effect<QueryParams, E, R>,
    // oxlint-disable-next-line ts/no-explicit-any
    tx?: Transaction<any> | MongoDatabase
  ): Effect.Effect<Output<T>, QueryError | E, R> => {
    // WARN(engine): Captured when the run is built: once it runs, the stack no longer holds the caller.
    const callSite = new Error('query failed')

    return Effect.gen(function* runQuery() {
      const queryParams = yield* getQueryParams
      const { connectionString } = queryParams
      const queryFn = options.query[queryParams.dialect]
      const connectionStringToShow = getConnectionStringToShow(
        connectionString,
        { withPathname: true, withProtocol: true }
      )
      const canShowToast = () =>
        queryParams.resourceId
          ? location.href.includes(queryParams.resourceId)
          : false
      let attempt = 0
      const done = yield* Deferred.make<undefined, QueryError>()
      // WARN(race): Concurrent reconnect waiters await `done`: an interrupted run lets them try on their own.
      yield* Effect.addFinalizer(() =>
        Deferred.succeed(done, undefined).pipe(
          Effect.andThen(
            Effect.sync(() =>
              reconnecting.set((state) =>
                state[connectionString]?.done === done
                  ? omit(state, [connectionString])
                  : state
              )
            )
          )
        )
      )
      if (queryParams.resourceId) {
        yield* watchForSlowQuery(queryParams.resourceId)
      }

      const exit = yield* Effect.suspend(() => {
        const waiting = attempt === 0 && reconnecting.get()[connectionString]
        return (waiting ? Deferred.await(waiting.done) : Effect.void).pipe(
          Effect.andThen(
            // WARN(race): Interruption waits for the statement: aborting only asks the driver to cancel, and a transaction's status is read once this returns.
            Effect.callback<
              T extends z.ZodType ? z.input<T> : unknown,
              QueryError
            >((resume, signal) => {
              // oxlint-disable-next-line ts/no-explicit-any
              const database: any =
                tx ?? getDatabase({ ...queryParams, signal })
              const statement = Promise.try(() => queryFn(database))
              statement
                .then((value) => resume(Effect.succeed(value)))
                .catch((error: unknown) =>
                  resume(
                    Effect.fail(isDriverError(error) ? error : toError(error))
                  )
                )
              return Effect.promise(() => Promise.allSettled([statement]))
            })
          )
        )
      }).pipe(
        Effect.tapError((failure) =>
          Effect.sync(() => {
            if (!isConnectionError(failure)) {
              return
            }
            attempt += 1
            reconnecting.set((state) =>
              state[connectionString] && state[connectionString].done !== done
                ? state
                : {
                    ...state,
                    [connectionString]: {
                      attempt,
                      done,
                      resourceId: queryParams.resourceId,
                    },
                  }
            )
          })
        ),
        Effect.retry({
          schedule: Schedule.spaced(RECONNECTION_DELAY),
          times: MAX_RECONNECTION_ATTEMPTS,
          // WARN(contract): A write whose response was lost may still have committed: never retry one.
          while: (error) => Boolean(options.type) && isConnectionError(error),
        }),
        Effect.exit
      )

      if (Exit.isSuccess(exit)) {
        yield* Deferred.succeed(done, undefined)
        if (canShowToast() && attempt > 0) {
          toast.success(
            `Database connection successful after reconnection ${attempt} attempt${attempt > 1 ? 's' : ''}.`,
            {
              description: connectionStringToShow,
              id: `reconnection-success-${connectionStringToShow}`,
            }
          )
        }
        const { type: resultType } = options
        return resultType
          ? yield* Effect.try({
              catch: toError,
              try: () => resultType.parse(exit.value) as Output<T>,
            })
          : (exit.value as Output<T>)
      }

      const failure = Cause.squash(exit.cause)
      if (failure instanceof Error) {
        failedAttempt(failure)
      }
      if (canShowToast() && isConnectionError(failure)) {
        toast.error(
          'Could not connect to the connection. Please check your network or connection server and try again.',
          {
            description: connectionStringToShow,
            id: `reconnection-error-${connectionStringToShow}`,
          }
        )
      }
      yield* Deferred.failCause(done, exit.cause)
      return yield* Effect.failCause(exit.cause).pipe(
        Effect.mapError((error) => withCallStack(error, callSite))
      )
    }).pipe(Effect.scoped)
  }

  return {
    run: (
      queryParams: QueryParams,
      // oxlint-disable-next-line ts/no-explicit-any
      tx?: Transaction<any> | MongoDatabase
    ) => runWith(Effect.succeed(queryParams), tx),
    runOn: (connectionResource: ConnectionResource) =>
      runWith(connectionResourceToQueryParams(connectionResource)),
    runOnConnection: (connection: Connection) =>
      runWith(connectionToQueryParams(connection)),
  }
}
