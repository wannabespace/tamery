import { Effect, Layer, ManagedRuntime } from 'effect'

import { RunnerRuns } from '~/modules/runner/lib/runs'

import { DeviceEncryption } from './device-encryption'

// WARN: Built from a dynamic import: the transport reads the collections, and the collections' sync handlers run on this runtime, so a static import closes a cycle.
const queryTransportLayer = Layer.unwrap(
  Effect.promise(() => import('~/core/runtime/dialects/transport')).pipe(
    Effect.map(({ QueryTransport }) => QueryTransport.layer)
  )
)

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(DeviceEncryption.layer, queryTransportLayer, RunnerRuns.layer)
)

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
