import { expect, test } from 'bun:test'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

import { getRoute } from './route'

const route = (
  type: ConnectionType,
  connectionString: string,
  syncType = SyncType.Cloud
) =>
  Effect.runPromise(
    getRoute({ connectionString, syncType, type }).pipe(
      Effect.match({
        onFailure: (failure) => failure,
        onSuccess: (success) => success,
      })
    )
  )

test.each([
  [ConnectionType.Postgres, 'postgresql://u:p@db.example.com/app'],
  [ConnectionType.MySQL, 'mysql://u:p@db.example.com/app'],
  [ConnectionType.MariaDB, 'mariadb://u:p@db.example.com/app'],
  [ConnectionType.ClickHouse, 'https://u:p@ch.example.com:8443/default'],
  [ConnectionType.SQLite, 'libsql://u:token@db.turso.io'],
])(
  '%s opens on the phone, whatever its sync type',
  async (type, connectionString) => {
    const routes = await Promise.all(
      Object.values(SyncType).map((syncType) =>
        route(type, connectionString, syncType)
      )
    )
    expect(routes).toEqual(
      Object.values(SyncType).map(() =>
        expect.objectContaining({ kind: 'device' })
      )
    )
  }
)

test('a phone engine on a private host still opens on the phone', async () => {
  expect(
    await route(ConnectionType.Postgres, 'postgresql://u:p@192.168.1.5/app')
  ).toMatchObject({ kind: 'device' })
})

test.each([
  [ConnectionType.MongoDB, 'mongodb+srv://u:p@cluster.mongodb.net/test'],
  [ConnectionType.MSSQL, 'sqlserver://u:p@db.example.com:1433/app'],
  [ConnectionType.Oracle, 'oracle://u:p@db.example.com:1521/FREEPDB1'],
])(
  '%s goes through the cloud proxy only as a Full connection',
  async (type, connectionString) => {
    expect(await route(type, connectionString)).toMatchObject({
      kind: 'cloud-proxy',
    })
    expect(
      await route(type, connectionString, SyncType.CloudWithoutSecrets)
    ).toMatchObject({ _tag: 'NotOnPhone', reason: 'not-synced' })
    expect(
      await route(type, connectionString, SyncType.CloudWithoutConnectionString)
    ).toMatchObject({ _tag: 'NotOnPhone', reason: 'not-synced' })
  }
)

test('the cloud proxy never gets a private host', async () => {
  expect(
    await route(ConnectionType.MongoDB, 'mongodb://u:p@localhost/test')
  ).toMatchObject({ _tag: 'NotOnPhone', reason: 'private-host' })
  expect(
    await route(ConnectionType.MSSQL, 'sqlserver://u:p@10.0.0.4:1433/app')
  ).toMatchObject({ _tag: 'NotOnPhone', reason: 'private-host' })
})

test('an SSH tunnel opens nowhere on the phone', async () => {
  expect(
    await route(
      ConnectionType.Postgres,
      'postgresql://u:p@db.internal/app?ssh_host=bastion.example.com'
    )
  ).toMatchObject({ _tag: 'NotOnPhone', reason: 'ssh' })
  expect(
    await route(
      ConnectionType.Oracle,
      'oracle://u:p@db.example.com/x?ssh_host=bastion.example.com'
    )
  ).toMatchObject({ _tag: 'NotOnPhone', reason: 'ssh' })
})

test('a database file opens only on a computer', async () => {
  expect(
    await route(ConnectionType.SQLite, 'sqlite:///Users/me/app.db')
  ).toMatchObject({ _tag: 'NotOnPhone', reason: 'file' })
  expect(
    await route(ConnectionType.DuckDB, 'duckdb:///Users/me/app.duckdb')
  ).toMatchObject({ _tag: 'NotOnPhone' })
})
