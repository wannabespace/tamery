import { expect, mock, test } from 'bun:test'

import { guessConnection } from '@tamery/connection/guess'
import { EMPTY_SSH_TUNNEL } from '@tamery/connection/ssh/params'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { FormApi } from '@tanstack/react-form'

import type { RunsOn } from '~/core/runtime/machine/pairing'

import type { ConnectionFormValues } from './connection-form'

const PAIRED = '0190a1b2-0000-7000-8000-000000000001' as RunsOn

mock.module('~/core/runtime/machine/pairing', () => ({
  CLOUD: 'cloud',
  defaultRunsOn: () => 'cloud',
  getConnectionRunsOn: () => 'cloud',
  getLatestPairedMachine: () => PAIRED,
  THIS_COMPUTER: 'this-computer',
}))

const { getFoundDatabase, getSuggestedRunsOn, suggestRunsOn } =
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

test('a public host Tamery Cloud cannot reach runs on the paired machine', () => {
  const remote = {
    ...pickFound('postgres://me@127.0.0.1:5432/app'),
    host: 'db.example.com',
  }
  expect(getSuggestedRunsOn({ ...remote, sshEnabled: true }, PAIRED)).toBe(
    PAIRED
  )
  expect(
    getSuggestedRunsOn(
      { ...remote, syncType: SyncType.CloudWithoutSecrets },
      PAIRED
    )
  ).toBe(PAIRED)
})

test('submitting a host typed without a blur takes the suggestion, a pick stays', () => {
  const form = new FormApi({
    defaultValues: pickFound('postgres://me@db.example.com:5432/app'),
  })
  form.mount()
  form.setFieldValue('host', '127.0.0.1', { dontUpdateMeta: true })
  suggestRunsOn(form as never)
  expect(form.state.values.runsOn).toBe(PAIRED)

  form.setFieldValue('runsOn', 'cloud')
  suggestRunsOn(form as never)
  expect(form.state.values.runsOn).toBe('cloud')
})
