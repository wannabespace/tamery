import { expect, test } from 'bun:test'

import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import { getAvailability } from './availability'

const connection = (
  overrides: Partial<Parameters<typeof getAvailability>[0]> = {}
) => ({
  isPasswordExists: false,
  provider: null,
  syncType: SyncType.CloudWithoutSecrets,
  type: ConnectionType.Postgres,
  ...overrides,
})

const string = (
  overrides: Partial<NonNullable<Parameters<typeof getAvailability>[1]>> = {}
) => ({
  isFile: false,
  isInternal: false,
  isPasswordPopulated: true,
  missingSecrets: [],
  usesSsh: false,
  ...overrides,
})

test('a full string on a phone engine is ready', () => {
  expect(getAvailability(connection(), string())).toEqual({ status: 'ready' })
})

test('engines the phone does not open are unsupported', () => {
  expect(
    getAvailability(connection({ type: ConnectionType.MongoDB }), string())
  ).toEqual({ reason: 'engine', status: 'unsupported' })
})

const mongo = (
  overrides: Partial<Parameters<typeof getAvailability>[0]> = {}
) =>
  connection({
    syncType: SyncType.Cloud,
    type: ConnectionType.MongoDB,
    ...overrides,
  })

test('a Full connection to an engine the phone does not open goes through the cloud proxy', () => {
  expect(getAvailability(mongo(), string())).toEqual({ status: 'ready' })
  expect(getAvailability(mongo(), string({ isInternal: true }))).toEqual({
    reason: 'private-host',
    status: 'unsupported',
  })
  expect(getAvailability(mongo(), string({ usesSsh: true }))).toEqual({
    reason: 'ssh',
    status: 'unsupported',
  })
  expect(getAvailability(mongo(), null)).toEqual({ status: 'resolving' })
})

test('a string without a host is a file on the computer, whatever the provider says', () => {
  const sqlite = connection({ type: ConnectionType.SQLite })
  expect(getAvailability(sqlite, string({ isFile: true }))).toEqual({
    reason: 'file',
    status: 'unsupported',
  })
  expect(getAvailability(sqlite, string())).toEqual({ status: 'ready' })
  expect(
    getAvailability(
      connection({ syncType: SyncType.Cloud, type: ConnectionType.DuckDB }),
      string({ isFile: true })
    )
  ).toEqual({ reason: 'file', status: 'unsupported' })
})

test('before its string arrives, SQLite no provider hosts is taken for a file', () => {
  expect(
    getAvailability(connection({ type: ConnectionType.SQLite }), null)
  ).toEqual({ reason: 'file', status: 'unsupported' })
  expect(
    getAvailability(
      connection({ provider: Provider.Turso, type: ConnectionType.SQLite }),
      null
    )
  ).toEqual({ status: 'resolving' })
})

test('SSH tunnels never open on the phone', () => {
  expect(getAvailability(connection(), string({ usesSsh: true }))).toEqual({
    reason: 'ssh',
    status: 'unsupported',
  })
})

test('without a local string it resolves, or asks for one when none syncs', () => {
  expect(getAvailability(connection(), null)).toEqual({ status: 'resolving' })
  expect(
    getAvailability(
      connection({ syncType: SyncType.CloudWithoutConnectionString }),
      null
    )
  ).toEqual({ status: 'needs-string' })
})

test('a password that exists but is not on this phone must be entered', () => {
  expect(
    getAvailability(
      connection({ isPasswordExists: true }),
      string({ isPasswordPopulated: false })
    )
  ).toEqual({ status: 'needs-password' })
})

test('a string missing secrets must be entered in full', () => {
  expect(
    getAvailability(connection(), string({ missingSecrets: ['access_token'] }))
  ).toEqual({ status: 'needs-string' })
})

const runsOn = (paired: boolean) => ({
  machineId: 'm1',
  name: 'Work laptop',
  pairing: paired
    ? {
        browserId: 'b1',
        key: 'k',
        machineId: 'm1',
        name: 'Work laptop',
        secret: 's',
      }
    : null,
})

test('a connection that runs on a paired machine is ready without any string on this iPhone', () => {
  expect(
    getAvailability(
      connection({
        syncType: SyncType.CloudWithoutConnectionString,
        type: ConnectionType.MongoDB,
      }),
      null,
      runsOn(true)
    )
  ).toEqual({ status: 'ready' })
  expect(
    getAvailability(connection(), string({ usesSsh: true }), runsOn(true))
  ).toEqual({
    status: 'ready',
  })
})

test('a connection that runs on a machine this iPhone has not connected asks to connect it', () => {
  expect(getAvailability(connection(), string(), runsOn(false))).toEqual({
    status: 'needs-machine',
  })
})
