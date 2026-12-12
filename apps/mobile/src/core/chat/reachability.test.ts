import { expect, mock, test } from 'bun:test'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

void mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => (key === 'runs-on-synced' ? 'true' : null),
    setItemSync: () => null,
  },
}))

const connections = new Map<string, unknown>()
const strings = new Map<string, unknown>()

void mock.module('../collections', () => ({
  cleanCollections: () => null,
  getCollections: () => ({
    connectionMachinesCollection: {
      isReady: () => true,
      toArray: [],
      utils: { isSynced: () => true },
    },
    connectionStringsCollection: { get: (id: string) => strings.get(id) },
    connectionsCollection: { get: (id: string) => connections.get(id) },
    machinesCollection: { toArray: [] },
  }),
  resetCollections: () => null,
}))

const { getUnreachableReason } = await import('./reachability')

const reason = (input: unknown) => Effect.runSync(getUnreachableReason(input))

test('a call without a known connection is not blocked', () => {
  expect(reason({})).toBeNull()
  expect(reason({ connectionId: 'missing' })).toBeNull()
})

test('a connection the phone can open is not blocked', () => {
  connections.set('ready', {
    id: 'ready',
    isPasswordExists: false,
    name: 'Shop',
    provider: null,
    syncType: SyncType.CloudWithoutSecrets,
    type: ConnectionType.Postgres,
  })
  strings.set('ready', {
    isInternal: false,
    isPasswordPopulated: true,
    missingSecrets: [],
    usesSsh: false,
  })
  expect(reason({ connectionId: 'ready' })).toBeNull()
})

test('a connection the phone cannot open names itself in the reason', () => {
  connections.set('mongo', {
    id: 'mongo',
    isPasswordExists: false,
    name: 'Events',
    provider: null,
    syncType: SyncType.CloudWithoutSecrets,
    type: ConnectionType.MongoDB,
  })
  expect(reason({ connectionId: 'mongo' })).toStartWith(
    'Open "Events" on this iPhone first.'
  )
})
