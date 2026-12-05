import { expect, mock, test } from 'bun:test'

import { guessConnection } from '@tamery/connection/guess'
import { EMPTY_SSH_TUNNEL } from '@tamery/connection/ssh/params'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'

import type { RunsOn } from '~/core/runtime/machine/pairing'

import type { ConnectionFormValues } from './connection-form'

mock.module('~/core/runtime/machine/pairing', () => ({
  CLOUD: 'cloud',
  defaultRunsOn: () => 'cloud',
  getConnectionRunsOn: () => 'cloud',
}))

const { getFoundDatabase, getSuggestedRunsOn } =
  await import('./connection-form')

const pickFound = (connectionString: string): ConnectionFormValues => {
  const parts = guessConnection(connectionString, true)?.parts
  if (!parts?.type) {
    throw new Error(`Can't read ${connectionString}`)
  }
  return {
    color: null,
    database: parts.database ?? '',
    foundDatabase: { connectionString, source: 'DBeaver' },
    host: parts.host ?? '',
    https: parts.https ?? null,
    label: '',
    name: 'found',
    options: parts.options ?? '',
    password: '',
    port: parts.port ?? '',
    provider: parts.provider ?? null,
    runsOn: 'cloud',
    ssh: EMPTY_SSH_TUNNEL,
    sshEnabled: false,
    syncType: SyncType.Cloud,
    type: parts.type,
    user: parts.user ?? '',
  }
}

test.each([
  'postgres://me@localhost:5433/app',
  'mysql://root@127.0.0.1:3306/shop',
  'postgres://me@db.local:5432/app?sslmode=require',
])(
  'a picked %s keeps its found password until the form names another server',
  (found) => {
    const picked = pickFound(found)
    expect(getFoundDatabase(picked)).toBe(picked.foundDatabase)
    expect(getFoundDatabase({ ...picked, database: 'other' })).toBe(
      picked.foundDatabase
    )
    for (const edit of [
      { host: 'evil.example' },
      { port: '6543' },
      { user: 'admin' },
      { password: 'typed' },
      { type: ConnectionType.MSSQL },
    ]) {
      expect(getFoundDatabase({ ...picked, ...edit })).toBeNull()
    }
  }
)

const PAIRED = '0190a1b2-0000-7000-8000-000000000001' as RunsOn

test.each([
  'postgres://me@127.0.0.1:5432/app',
  'postgres://me@10.0.0.5:5432/app',
  'sqlite:///Users/me/app.db',
  'duckdb:///Users/me/data.duckdb',
])('a new %s runs on the paired machine', (connectionString) => {
  expect(getSuggestedRunsOn(pickFound(connectionString), PAIRED)).toBe(PAIRED)
})

test('a public or blank host, or no paired machine, keeps Tamery Cloud', () => {
  const local = pickFound('postgres://me@127.0.0.1:5432/app')
  expect(getSuggestedRunsOn(local, null)).toBe('cloud')
  expect(getSuggestedRunsOn({ ...local, host: 'db.example.com' }, PAIRED)).toBe(
    'cloud'
  )
  expect(getSuggestedRunsOn({ ...local, host: ' ' }, PAIRED)).toBe('cloud')
})
