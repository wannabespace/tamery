import { beforeEach, expect, mock, test } from 'bun:test'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect, Layer, Redacted, Result } from 'effect'

const kv = new Map<string, string>()
void mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, value: string) => kv.set(key, value),
  },
}))

const routes = {
  ready: false,
  rows: [] as { connectionId: string; machineId: string }[],
  synced: false,
}
const decrypted: string[] = []
void mock.module('../collections', () => ({
  getCollections: () => ({
    connectionMachinesCollection: {
      isReady: () => routes.ready,
      get toArray() {
        return routes.rows
      },
      utils: { isSynced: () => routes.synced },
    },
    connectionStringsCollection: {
      utils: {
        decrypt: (id: string) =>
          Effect.sync(() => {
            decrypted.push(id)
            return Redacted.make('postgresql://u:p@db.example.com/app')
          }),
      },
    },
    machinesCollection: { toArray: [] },
  }),
}))
void mock.module('../runtime', () => ({ runtime: {} }))
void mock.module('../network/online', () => ({
  isOnline: Effect.succeed(true),
}))

const { ApiClient } = await import('../api/api')
const { Engine } = await import('../engine/engine')
const { DeviceEncryption } = await import('../storage/device-encryption')
const engineErrors = await import('../engine/errors')
const { diagnoseFailure } = await import('../engine/diagnose')
void mock.module('../engine', () => ({
  ...engineErrors,
  diagnoseFailure,
  Engine,
}))
const { runsOnSynced } = await import('../storage/preferences')
const { machinePairings } = await import('../machine/pairings')
const { execute } = await import('./run')

const targets: Record<string, unknown>[] = []
const engine = Layer.succeed(Engine, {
  cancel: () => Effect.void,
  execute: (target: Record<string, unknown>) =>
    Effect.sync(() => {
      targets.push(target)
      return { duration: 1, result: [] }
    }),
  // WARN(cast): A fake answers only what `execute` calls.
} as never)

const connection = {
  id: 'c1',
  isPasswordExists: false,
  name: 'Shop',
  provider: null,
  syncType: SyncType.Cloud,
  type: ConnectionType.Postgres,
  // WARN(cast): Only the fields `execute` reads.
} as never

const run = () =>
  Effect.runPromise(
    Effect.result(
      execute(connection, { query: 'SELECT 1', resourceName: null })
    ).pipe(
      Effect.provide(engine),
      Effect.provide(Layer.succeed(ApiClient, {} as never)),
      Effect.provide(Layer.succeed(DeviceEncryption, {} as never))
    )
  )

beforeEach(() => {
  decrypted.length = 0
  targets.length = 0
  routes.ready = true
  routes.rows = []
  routes.synced = true
  runsOnSynced.set(true)
  machinePairings.set({})
})

test.each([
  [
    'loaded',
    () => {
      routes.ready = false
    },
  ],
  [
    'synced this launch',
    () => {
      routes.synced = false
    },
  ],
  ['ever synced for this sign-in', () => runsOnSynced.set(false)],
] as const)(
  'until Runs on is %s, a connection runs nowhere, though this iPhone holds its string',
  async (_, forget) => {
    forget()
    const result = await run()
    expect(Result.isFailure(result)).toBe(true)
    expect(result).toMatchObject({ failure: { title: 'Syncing' } })
    expect(decrypted).toEqual([])
    expect(targets).toEqual([])
  }
)

test('a connection whose Runs on names a machine never runs on this iPhone', async () => {
  routes.rows = [{ connectionId: 'c1', machineId: 'm1' }]
  expect(await run()).toMatchObject({
    failure: { title: 'Connect machine' },
  })
  const pairing = {
    browserId: 'b1',
    key: 'k',
    machineId: 'm1',
    name: 'Work laptop',
    secret: 's',
  }
  machinePairings.set({ m1: pairing })
  expect(Result.isSuccess(await run())).toBe(true)
  expect(targets).toEqual([expect.objectContaining({ machine: pairing })])
  expect(decrypted).toEqual([])
})

test('a known route with no machine runs on this iPhone', async () => {
  expect(Result.isSuccess(await run())).toBe(true)
  expect(decrypted).toEqual(['c1'])
})
