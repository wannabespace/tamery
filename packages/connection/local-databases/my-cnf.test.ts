import { afterAll, describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { Effect, Result } from 'effect'

import { Keychain } from './keychain'
import { myCnf } from './my-cnf'

const dir = await mkdtemp(path.join(tmpdir(), 'my-cnf-'))

afterAll(() => rm(dir, { force: true, recursive: true }))

const read = async (contents: string) => {
  const file = path.join(dir, '.my.cnf')
  await writeFile(file, contents)
  return Effect.runPromise(
    myCnf.read(file).pipe(Effect.provide(Keychain.layer), Effect.result)
  )
}

describe('myCnf', () => {
  it('reads quoted values, inline comments and directives of a real option file', async () => {
    expect(
      await read(`# ~/.my.cnf
!includedir /etc/mysql/conf.d/

[client]
user = root
password = "p#ss;w\\"rd"
host = 127.0.0.1
port = 3307   # non-default
socket = /tmp/mysql.sock

[mysql]
database = shop ; default schema
no-auto-rehash

[mysqldump]
quick
max_allowed_packet = 16M
`)
    ).toStrictEqual(
      Result.succeed([
        {
          name: '',
          parts: {
            database: 'shop',
            host: '127.0.0.1',
            password: 'p#ss;w"rd',
            port: '3307',
            type: ConnectionType.MySQL,
            user: 'root',
          },
        },
      ])
    )
  })

  it('reads a single-quoted password and Windows line endings', async () => {
    expect(
      await read("[client]\r\nuser=me\r\npassword='it#s;mine'\r\n")
    ).toStrictEqual(
      Result.succeed([
        {
          name: '',
          parts: {
            host: 'localhost',
            password: 'it#s;mine',
            type: ConnectionType.MySQL,
            user: 'me',
          },
        },
      ])
    )
  })

  it('finds nothing without a [client] or [mysql] group', async () => {
    expect(await read('[mysqldump]\nuser=backup\n')).toStrictEqual(
      Result.succeed([])
    )
  })

  it('fails on a password with no value, which asks for one at the prompt', async () => {
    const result = await read('[client]\nuser=me\npassword\n')
    expect(Result.isFailure(result) && result.failure._tag).toBe('FinderFailed')
  })
})
