import { Effect, Layer, ManagedRuntime } from 'effect'

import { MachineClients } from '~/core/runtime/machine/client'
import { RunnerRuns } from '~/modules/runner/lib/runs'

import { ApiClient } from './api'
import { DeviceEncryption } from './device-encryption'
import { ProxyClient } from './proxy-client'

// WARN(engine): A dynamic import: the transport reads the collections, whose sync handlers run on this runtime, so a static import closes a cycle.
const queryTransportLayer = Layer.unwrap(
  Effect.promise(() => import('~/core/runtime/dialects/transport')).pipe(
    Effect.map(({ QueryTransport }) => QueryTransport.layer)
  )
)

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    ApiClient.layer,
    DeviceEncryption.layer,
    MachineClients.layer,
    ProxyClient.layer,
    queryTransportLayer,
    RunnerRuns.layer
  )
)

import.meta.hot?.dispose(() => runtime.dispose())

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
