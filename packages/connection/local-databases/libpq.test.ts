import { afterAll, describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import { Keychain } from './keychain'
import { pgService } from './libpq'

const dir = await mkdtemp(path.join(tmpdir(), 'pg-service-'))

afterAll(() => rm(dir, { force: true, recursive: true }))

const read = async (contents: string) => {
  const file = path.join(dir, 'pg_service.conf')
  await writeFile(file, contents)
  return Effect.runPromise(
    pgService.read(file).pipe(Effect.provide(Keychain.layer))
  )
}

describe('pgService', () => {
  it('reads every service of a commented file, host defaulting to localhost', async () => {
    expect(
      await read(`# ~/.pg_service.conf
; written by hand

[mydb]
host=somehost
port=5433
user=admin

[prod]
host = db.prod.example.com
dbname = app
user = deploy
password = s3cret
sslmode=verify-full
connect_timeout=10

[local]
dbname=scratch
`)
    ).toStrictEqual([
      {
        name: 'mydb',
        parts: {
          database: undefined,
          host: 'somehost',
          password: undefined,
          port: '5433',
          type: ConnectionType.Postgres,
          user: 'admin',
        },
      },
      {
        name: 'prod',
        parts: {
          database: 'app',
          host: 'db.prod.example.com',
          password: 's3cret',
          port: undefined,
          type: ConnectionType.Postgres,
          user: 'deploy',
        },
      },
      {
        name: 'local',
        parts: {
          database: 'scratch',
          host: 'localhost',
          password: undefined,
          port: undefined,
          type: ConnectionType.Postgres,
          user: undefined,
        },
      },
    ])
  })

  it('reads a file saved with Windows line endings', async () => {
    expect(
      await read('[win]\r\nhost=db.local\r\nport=5432\r\ndbname=app\r\n')
    ).toMatchObject([
      {
        name: 'win',
        parts: { database: 'app', host: 'db.local', port: '5432' },
      },
    ])
  })

  it('skips a service with a key that has no value, keeping the others', async () => {
    expect(await read('[broken]\nhost\n[ok]\nhost=db.local\n')).toMatchObject([
      { name: 'ok', parts: { host: 'db.local' } },
    ])
  })

  it('finds nothing in a file of comments only', async () => {
    expect(await read('# nothing here\n\n; still nothing\n')).toStrictEqual([])
  })
})
