import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { Executor } from '@tamery/connection/queries/executor'
import { queryLayer } from '@tamery/connection/queries/executors'
import { resourceConnectionString } from '@tamery/connection/utils'
import { isConnectionError } from '@tamery/shared/connections'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { getDialect } from '@tamery/shared/enums/connection-type'
import type { SyncType } from '@tamery/shared/enums/sync-type'
import { dialects, readsOnly } from '@tamery/sql'
import { Context, Effect, Layer, Redacted, ScopedRef } from 'effect'

import type { MachinePairing } from '../machine/pairings'
import type { NotOnPhone, PrivateCertificateUnsupported } from './errors'
import { ProxyRefused, ProxyUnreachable } from './errors'
import { PHONE_MAX_ROWS } from './limits'
import { ProxyClient } from './proxy-client'
import type { RemoteCalls, RemoteFailure } from './remote-calls'
import { MachineQueries } from './remote-calls'
import type { Route } from './route'
import { getRoute } from './route'
import { assertSystemTrust } from './system-trust'

interface TargetBase {
  connectionId: string
  resourceName?: string | null
  type: ConnectionType
}

export type EngineTarget =
  | (TargetBase & {
      connectionString: Redacted.Redacted<string>
      machine?: undefined
      syncType: SyncType
    })
  | (TargetBase & { machine: MachinePairing })

export interface EngineQuery {
  maxRows?: number
  queryId?: string
  query: string
  readOnly?: boolean
  values?: unknown[]
}

export type EngineFailure =
  | NotOnPhone
  | PrivateCertificateUnsupported
  | RemoteFailure

type ProxyError = Effect.Error<
  ReturnType<typeof ProxyClient.Service.ExecuteQuery>
>

const proxyFailure = <A, R>(call: Effect.Effect<A, ProxyError, R>) =>
  call.pipe(
    Effect.mapError((failed) => {
      switch (failed._tag) {
        case 'DriverFailed': {
          return failed.failure
        }
        case 'RpcClientError': {
          return new ProxyUnreachable({ cause: failed })
        }
        default: {
          return new ProxyRefused({
            message: failed.message,
            reason: failed._tag,
          })
        }
      }
    })
  )

// WARN(security): `readsOnly` passes a `SELECT f()` that writes, so a read nobody confirmed runs in a rolled-back read-only transaction (security.md).
const READ_ONLY = 'read only'

const proxyInput = ({ connectionId, resourceName }: EngineTarget) => ({
  connectionId,
  resourceName,
})

const make = (services: Layer.Layer<Executors>) =>
  Effect.gen(function* makeEngine() {
    const proxy = yield* ProxyClient
    const machines = yield* MachineQueries
    const cloud: RemoteCalls = {
      BeginTransaction: (input) => proxyFailure(proxy.BeginTransaction(input)),
      CancelQuery: (input) => proxyFailure(proxy.CancelQuery(input)),
      ExecuteQuery: (input) => proxyFailure(proxy.ExecuteQuery(input)),
      ExecuteTransactionQuery: (input) =>
        proxyFailure(proxy.ExecuteTransactionQuery(input)),
      RollbackTransaction: (input) =>
        proxyFailure(proxy.RollbackTransaction(input)),
    }
    const build = Effect.map(Layer.build(services), (context) => ({
      context,
      warmed: new Set<string>(),
    }))
    const built = yield* ScopedRef.fromAcquire(build)

    const onDevice = <A>(
      route: Route,
      call: (executor: typeof Executor.Service) => Effect.Effect<A, DriverError>
    ) =>
      Effect.gen(function* device() {
        const { context } = yield* ScopedRef.get(built)
        return yield* Effect.andThen(Executor, call).pipe(
          Effect.provide(Executors.get(route.dialect)),
          Effect.provideContext(context)
        )
      })

    const reset = ScopedRef.set(built, build)

    const warm = (connectionString: string) =>
      Effect.andThen(ScopedRef.get(built), ({ warmed }) =>
        Effect.sync(() => warmed.add(connectionString))
      )

    // WARN(contract): iOS kills a backgrounded app's sockets unseen by the pool: a read on a pool that once answered runs once more on fresh pools, a write never retries.
    const recovering = <A>(
      attempt: Effect.Effect<A, DriverError>,
      {
        connectionString,
        readOnly,
      }: { connectionString: string; readOnly: boolean }
    ) =>
      Effect.gen(function* recover() {
        const before = yield* ScopedRef.get(built)
        return yield* attempt.pipe(
          Effect.tap(() => warm(connectionString)),
          Effect.catchIf(
            (failure) =>
              readOnly &&
              before.warmed.has(connectionString) &&
              isConnectionError(Redacted.value(failure.cause)),
            (failure) =>
              Effect.gen(function* retryOnce() {
                if ((yield* ScopedRef.get(built)) === before) {
                  yield* reset
                }
                return yield* attempt.pipe(
                  Effect.tap(() => warm(connectionString)),
                  Effect.catch(() => Effect.fail(failure))
                )
              })
          )
        )
      })

    const resolve = Effect.fn(function* resolve(target: EngineTarget) {
      if (target.machine) {
        return {
          calls: machines.calls(target.machine),
          dialect: getDialect(target.type),
          kind: 'remote' as const,
        }
      }
      const connectionString = Redacted.value(target.connectionString)
      const route = yield* getRoute({ ...target, connectionString })
      if (route.kind === 'cloud-proxy') {
        return {
          calls: cloud,
          dialect: route.dialect,
          kind: 'remote' as const,
        }
      }
      yield* assertSystemTrust(connectionString)
      return { connectionString, kind: 'device' as const, route }
    })

    return {
      cancel: Effect.fn(function* cancel(
        target: EngineTarget,
        queryId: string
      ) {
        const resolved = yield* resolve(target)
        if (resolved.kind === 'remote') {
          return yield* resolved.calls.CancelQuery({
            ...proxyInput(target),
            dialect: resolved.dialect,
            queryId,
          })
        }
        return yield* onDevice(resolved.route, (executor) =>
          executor.cancel({
            connectionString: resourceConnectionString(
              resolved.connectionString,
              target.resourceName ?? null
            ),
            queryId,
          })
        )
      }),

      execute: Effect.fn(function* execute(
        target: EngineTarget,
        { maxRows, query, queryId, readOnly = false, values }: EngineQuery
      ) {
        const resolved = yield* resolve(target)
        const run = {
          maxRows: Math.min(maxRows ?? PHONE_MAX_ROWS, PHONE_MAX_ROWS),
          query,
          queryId,
        }
        if (resolved.kind === 'remote') {
          const { calls, dialect } = resolved
          const input = { ...proxyInput(target), dialect }
          return yield* readOnly
            ? Effect.acquireUseRelease(
                calls.BeginTransaction({ ...input, accessMode: READ_ONLY }),
                ({ txId }) =>
                  calls.ExecuteTransactionQuery({
                    ...run,
                    dialect,
                    txId,
                    values: values ?? [],
                  }),
                ({ txId }) =>
                  Effect.ignore(calls.RollbackTransaction({ dialect, txId }))
              )
            : calls.ExecuteQuery({ ...input, ...run, values })
        }
        const { connectionString, route } = resolved
        const resourceString = resourceConnectionString(
          connectionString,
          target.resourceName ?? null
        )
        return yield* recovering(
          onDevice(route, (executor) =>
            readOnly
              ? Effect.acquireUseRelease(
                  executor.beginTransaction({
                    accessMode: READ_ONLY,
                    connectionString: resourceString,
                  }),
                  ({ txId }) =>
                    executor.executeTransaction({
                      ...run,
                      txId,
                      values: values ?? [],
                    }),
                  ({ txId }) =>
                    Effect.ignore(executor.rollbackTransaction({ txId }))
                )
              : executor.execute({
                  ...run,
                  connectionString: resourceString,
                  values,
                })
          ),
          {
            connectionString,
            readOnly: readOnly || readsOnly(query, dialects[route.dialect]),
          }
        )
      }),

      reset,
    }
  })

export class Engine extends Context.Service<
  Engine,
  Effect.Success<ReturnType<typeof make>>
>()('mobile/Engine') {
  static readonly layerWith = (services: Layer.Layer<Executors>) =>
    Layer.effect(this, make(services))

  static readonly layer = this.layerWith(queryLayer)
}
