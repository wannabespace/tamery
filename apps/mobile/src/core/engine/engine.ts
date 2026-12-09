import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { Executor } from '@tamery/connection/queries/executor'
import { queryLayer } from '@tamery/connection/queries/executors'
import { resourceConnectionString } from '@tamery/connection/utils'
import { isConnectionError } from '@tamery/shared/connections'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import type { SyncType } from '@tamery/shared/enums/sync-type'
import { dialects, readsOnly } from '@tamery/sql'
import { Context, Effect, Layer, Redacted, ScopedRef } from 'effect'

import type { NotOnPhone, PrivateCertificateUnsupported } from './errors'
import { ProxyRefused, ProxyUnreachable } from './errors'
import { PHONE_MAX_ROWS } from './limits'
import { ProxyClient } from './proxy-client'
import type { Route } from './route'
import { getRoute } from './route'
import { assertSystemTrust } from './system-trust'

export interface EngineTarget {
  connectionId: string
  connectionString: Redacted.Redacted<string>
  resourceName?: string | null
  syncType: SyncType
  type: ConnectionType
}

export interface EngineQuery {
  maxRows?: number
  queryId?: string
  query: string
  values?: unknown[]
}

export type EngineFailure =
  | DriverError
  | NotOnPhone
  | PrivateCertificateUnsupported
  | ProxyRefused
  | ProxyUnreachable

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

const proxyInput = ({ connectionId, resourceName }: EngineTarget) => ({
  connectionId,
  resourceName,
})

const make = (services: Layer.Layer<Executors>) =>
  Effect.gen(function* makeEngine() {
    const proxy = yield* ProxyClient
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
      const connectionString = Redacted.value(target.connectionString)
      const route = yield* getRoute({ ...target, connectionString })
      if (route.kind === 'device') {
        yield* assertSystemTrust(connectionString)
      }
      return { connectionString, route }
    })

    return {
      cancel: Effect.fn(function* cancel(
        target: EngineTarget,
        queryId: string
      ) {
        const { connectionString, route } = yield* resolve(target)
        return yield* route.kind === 'device'
          ? onDevice(route, (executor) =>
              executor.cancel({
                connectionString: resourceConnectionString(
                  connectionString,
                  target.resourceName ?? null
                ),
                queryId,
              })
            )
          : proxyFailure(
              proxy.CancelQuery({
                ...proxyInput(target),
                dialect: route.dialect,
                queryId,
              })
            )
      }),

      execute: Effect.fn(function* execute(
        target: EngineTarget,
        { maxRows, query, queryId, values }: EngineQuery
      ) {
        const { connectionString, route } = yield* resolve(target)
        const limit = Math.min(maxRows ?? PHONE_MAX_ROWS, PHONE_MAX_ROWS)
        if (route.kind === 'cloud-proxy') {
          return yield* proxyFailure(
            proxy.ExecuteQuery({
              ...proxyInput(target),
              dialect: route.dialect,
              maxRows: limit,
              query,
              queryId,
              values,
            })
          )
        }
        return yield* recovering(
          onDevice(route, (executor) =>
            executor.execute({
              connectionString: resourceConnectionString(
                connectionString,
                target.resourceName ?? null
              ),
              maxRows: limit,
              query,
              queryId,
              values,
            })
          ),
          {
            connectionString,
            readOnly: readsOnly(query, dialects[route.dialect]),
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
