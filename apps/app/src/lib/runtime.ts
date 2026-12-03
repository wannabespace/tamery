import { scheduleTask } from '@effect/atom-react'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { Atom, AtomRegistry, Reactivity } from 'effect/reactivity'

import { RunnerRuns } from '~/modules/runner/lib/runs'

import { DeviceEncryption } from './device-encryption'

// WARN(engine): A dynamic import: the transport reads the collections, whose sync handlers run on this runtime, so a static import closes a cycle.
const queryTransportLayer = Layer.unwrap(
  Effect.promise(() => import('~/core/runtime/dialects/transport')).pipe(
    Effect.map(({ QueryTransport }) => QueryTransport.layer)
  )
)

export const registry = AtomRegistry.make({ scheduleTask })

const layer = Layer.mergeAll(
  DeviceEncryption.layer,
  queryTransportLayer,
  RunnerRuns.layer,
  Reactivity.layer,
  Layer.succeed(AtomRegistry.AtomRegistry, registry)
)

// WARN(engine): One memo map for the managed runtime and the atom runtimes, so a layer both use is built once and `Reactivity` is the instance atoms listen on.
const memoMap = Layer.makeMemoMapUnsafe()

export const runtime = ManagedRuntime.make(layer, { memoMap })

export const atomRuntime = Atom.context({ memoMap })

export const appAtoms = atomRuntime(layer)

export const reactivityKey = (
  ...segments: readonly (string | number | null)[]
) => segments.join(':')

export const prefixKeys = (...segments: readonly (string | number | null)[]) =>
  segments.map((_, index) => reactivityKey(...segments.slice(0, index + 1)))

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
