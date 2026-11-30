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
  it('reads quoted values and comments as the mysql client does', async () => {
    expect(
      await read(`# ~/.my.cnf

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
            database: 'shop ; default schema',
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

  it('reads MySQL escapes and keeps true, false and null as text', async () => {
    expect(
      await read(
        "[client]\npassword = a\\sb\\\\c\\'d\\qe\nuser = 'false'\nhost = null\nport=3306#x\ndatabase = it#s\n"
      )
    ).toStrictEqual(
      Result.succeed([
        {
          name: '',
          parts: {
            database: 'it',
            host: 'null',
            password: "a b\\c'd\\qe",
            port: '3306',
            type: ConnectionType.MySQL,
            user: 'false',
          },
        },
      ])
    )
  })

  it('lets a later option win across [client] and [mysql], as the mysql client does', async () => {
    expect(
      await read(
        '[client]\nuser=a\nhost=h\n[mysql]\nuser=m\n[client.eu]\nhost=eu\n[ Client ]\nhost=spaced\n[CLIENT  ]\nuser=last\n'
      )
    ).toMatchObject(Result.succeed([{ parts: { host: 'h', user: 'last' } }]))
  })

  it('reads the groups after an option with no group, which the mysql client rejects', async () => {
    expect(await read('client=1\n[client]\nuser=u\n')).toMatchObject(
      Result.succeed([{ parts: { user: 'u' } }])
    )
  })

  it('skips !include and !includedir without reading the files they name', async () => {
    const included = path.join(dir, 'included.cnf')
    await writeFile(included, '[client]\nport=3311\n')
    expect(
      await read(
        `[client]\n!include ${included}\n!includedir ${dir}\nuser=me\n`
      )
    ).toStrictEqual(
      Result.succeed([
        {
          name: '',
          parts: { host: 'localhost', type: ConnectionType.MySQL, user: 'me' },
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
