import { expect, test } from 'bun:test'

import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import { canResolve, getAvailability } from './availability'

const PHONE = { kind: 'phone' } as const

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
  expect(getAvailability(connection(), string(), PHONE)).toEqual({
    status: 'ready',
  })
})

test('engines the phone does not open are unsupported', () => {
  expect(
    getAvailability(
      connection({ type: ConnectionType.MongoDB }),
      string(),
      PHONE
    )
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
  expect(getAvailability(mongo(), string(), PHONE)).toEqual({ status: 'ready' })
  expect(getAvailability(mongo(), string({ isInternal: true }), PHONE)).toEqual(
    {
      reason: 'private-host',
      status: 'unsupported',
    }
  )
  expect(getAvailability(mongo(), string({ usesSsh: true }), PHONE)).toEqual({
    reason: 'ssh',
    status: 'unsupported',
  })
  expect(getAvailability(mongo(), null, PHONE)).toEqual({ status: 'resolving' })
})

test('a string without a host is a file on the computer, whatever the provider says', () => {
  const sqlite = connection({ type: ConnectionType.SQLite })
  expect(getAvailability(sqlite, string({ isFile: true }), PHONE)).toEqual({
    reason: 'file',
    status: 'unsupported',
  })
  expect(getAvailability(sqlite, string(), PHONE)).toEqual({ status: 'ready' })
  expect(
    getAvailability(
      connection({ syncType: SyncType.Cloud, type: ConnectionType.DuckDB }),
      string({ isFile: true }),
      PHONE
    )
  ).toEqual({ reason: 'file', status: 'unsupported' })
})

test('before its string arrives, SQLite no provider hosts is taken for a file', () => {
  expect(
    getAvailability(connection({ type: ConnectionType.SQLite }), null, PHONE)
  ).toEqual({ reason: 'file', status: 'unsupported' })
  expect(
    getAvailability(
      connection({ provider: Provider.Turso, type: ConnectionType.SQLite }),
      null,
      PHONE
    )
  ).toEqual({ status: 'resolving' })
})

test('SSH tunnels never open on the phone', () => {
  expect(
    getAvailability(connection(), string({ usesSsh: true }), PHONE)
  ).toEqual({
    reason: 'ssh',
    status: 'unsupported',
  })
})

test('without a local string it resolves, or asks for one when none syncs', () => {
  expect(getAvailability(connection(), null, PHONE)).toEqual({
    status: 'resolving',
  })
  expect(
    getAvailability(
      connection({ syncType: SyncType.CloudWithoutConnectionString }),
      null,
      PHONE
    )
  ).toEqual({ status: 'needs-string' })
})

test('a password that exists but is not on this phone must be entered', () => {
  expect(
    getAvailability(
      connection({ isPasswordExists: true }),
      string({ isPasswordPopulated: false }),
      PHONE
    )
  ).toEqual({ status: 'needs-password' })
})

test('a string missing secrets must be entered in full', () => {
  expect(
    getAvailability(
      connection(),
      string({ missingSecrets: ['access_token'] }),
      PHONE
    )
  ).toEqual({ status: 'needs-string' })
})

const runsOn = (paired: boolean) => ({
  kind: 'machine' as const,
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

test('a connection whose Runs on is not known yet waits, whatever this iPhone holds', () => {
  expect(getAvailability(connection(), string(), { kind: 'unknown' })).toEqual({
    status: 'resolving',
  })
})

test('only a connection that runs on this iPhone fetches its string here', () => {
  const full = connection({ syncType: SyncType.Cloud })
  expect(canResolve(full, PHONE)).toBe(true)
  expect(canResolve(full, runsOn(true))).toBe(false)
  expect(canResolve(full, runsOn(false))).toBe(false)
  expect(canResolve(full, { kind: 'unknown' })).toBe(false)
  expect(
    canResolve(
      connection({ syncType: SyncType.CloudWithoutConnectionString }),
      PHONE
    )
  ).toBe(false)
})
