import { catchORPCErrorCode, createEffectClient } from '@orpc/effect'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import type { QueryOutcome } from '@tamery/connection/queries/executor'
import { describeConnectionString } from '@tamery/connection/utils'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { toError } from '@tamery/shared/utils'
import { Context, Effect, Layer, Schema } from 'effect'

import { getCollections } from '~/core/collections'
import { fetchingConfig } from '~/core/connection/fetching-config'
import type { QueryLogEntry, QueryLogFinish } from '~/core/runtime/log'
import { MachineNotPairedError } from '~/core/runtime/machine/errors'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import {
  defaultRunsOn,
  getConnectionRunsOn,
  getMachineRouteById,
  THIS_COMPUTER,
} from '~/core/runtime/machine/pairing'
import { orpcProxy } from '~/lib/orpc'

import { QueryNotSent } from './errors'

export interface DialectOptions {
  connectionString: string
  connectionId?: string
  runsOn?: RunsOn
  resourceId?: string
  resultSets?: { maxRows: number }
  signal?: AbortSignal
  txId?: string
  log?: (entry: QueryLogEntry) => QueryLogFinish
}

const cloudQuery = createEffectClient(orpcProxy).query

const getCloudProxyInput = (options: DialectOptions) => {
  if (options.resourceId) {
    return { resourceId: options.resourceId }
  }
  if (options.connectionId) {
    return { connectionId: options.connectionId }
  }
  return { connectionString: options.connectionString }
}

const getRunsOn = (connectionId: string | undefined, options: DialectOptions) =>
  options.runsOn ??
  (connectionId ? getConnectionRunsOn(connectionId) : defaultRunsOn())

const resolveTransport = (dialect: Dialect, options: DialectOptions) =>
  Effect.gen(function* getTransport() {
    const { connectionsCollection, connectionsResourcesCollection } =
      getCollections()
    const resource = options.resourceId
      ? connectionsResourcesCollection.get(options.resourceId)
      : null
    const connectionId = options.connectionId || resource?.connectionId
    const connection = connectionId
      ? (connectionsCollection.get(connectionId) ?? null)
      : null
    const runsOn = getRunsOn(connectionId, options)
    const machineRoute = connectionId
      ? getMachineRouteById(runsOn, connectionId)
      : null
    const config = fetchingConfig(connection, {
      runsOn,
      machine: machineRoute,
      connectionString: describeConnectionString(options.connectionString),
      draft: !connectionId,
    })

    if (machineRoute && !machineRoute.pairing) {
      return yield* new MachineNotPairedError({ route: machineRoute })
    }

    if (!config.canSend) {
      return yield* new QueryNotSent({
        message: config.reason ?? 'This connection is still loading.',
      })
    }

    if (machineRoute?.pairing && connectionId) {
      return {
        input: { connectionId, resourceName: resource?.name ?? null },
        kind: 'proxy' as const,
        proxy: createEffectClient(machine.client(machineRoute.pairing)).query[
          dialect
        ],
      }
    }

    const electron = window.electron?.query[dialect]
    if (electron && runsOn === THIS_COMPUTER) {
      return { electron, kind: 'electron' as const }
    }

    return {
      input: getCloudProxyInput(options),
      kind: 'proxy' as const,
      proxy: cloudQuery[dialect],
    }
  })

export type Transport = Effect.Success<ReturnType<typeof resolveTransport>>

const decodeFailure = Schema.decodeUnknownEffect(DriverErrorSchema)

export const fromDesktop = <A>(call: () => Promise<QueryOutcome<A>>) =>
  Effect.tryPromise({ catch: toError, try: call }).pipe(
    Effect.andThen((outcome) =>
      'failure' in outcome
        ? decodeFailure(outcome.failure).pipe(Effect.orDie, Effect.flip)
        : Effect.succeed(outcome.success)
    )
  )

// WARN: A driver failure arrives as `INTERNAL_SERVER_ERROR` carrying the encoded `DriverError` in `data` (`@tamery/query-proxy`); any other failure keeps its own error.
export const fromServer = <A, E>(call: Effect.Effect<A, E>) =>
  call.pipe(
    catchORPCErrorCode('INTERNAL_SERVER_ERROR', (failure) =>
      decodeFailure(failure.data).pipe(
        Effect.matchEffect({
          onFailure: () => Effect.fail(failure),
          onSuccess: Effect.fail,
        })
      )
    )
  )

const make = Effect.sync(() => {
  const pinned = new Map<string, Transport>()
  return {
    current: resolveTransport,
    open: <E>(
      dialect: Dialect,
      options: DialectOptions,
      open: (transport: Transport) => Effect.Effect<{ txId: string }, E>
    ) =>
      Effect.gen(function* openPinned() {
        const transport = yield* resolveTransport(dialect, options)
        const opened = yield* open(transport)
        pinned.set(opened.txId, transport)
        return opened
      }),
    pinned: (dialect: Dialect, options: DialectOptions, txId: string) => {
      const transport = pinned.get(txId)
      return transport
        ? Effect.succeed(transport)
        : resolveTransport(dialect, options)
    },
    release: (txId: string) => Effect.sync(() => pinned.delete(txId)),
  }
})

export class QueryTransport extends Context.Service<
  QueryTransport,
  Effect.Success<typeof make>
>()('runtime/QueryTransport') {
  static readonly layer = Layer.effect(this, make)
}
