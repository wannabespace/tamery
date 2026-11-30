import { expect, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

import { EncryptionKeys, Workspaces } from '~/modules/workspaces'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

const SERVER_VERSION = new Date(Date.UTC(2026, 0, 1, 10, 30))
const minutes = (offset: number) =>
  new Date(SERVER_VERSION.getTime() + offset * 60_000)

const query = {
  query: {
    connections: {
      findFirst: () =>
        Promise.resolve({
          connectionString: 'encrypted',
          isPasswordExists: true,
          updatedAt: SERVER_VERSION,
          workspaceId: 'workspace',
        }),
    },
  },
}

const { Connections } = await import('./connections')
const connections = await ManagedRuntime.make(
  Connections.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Db, {
          transaction: (run) => run,
          use: (run) => Effect.promise(() => run(query as never)),
        }),
        Layer.succeed(EncryptionKeys, {
          decrypt: () => Effect.succeed('postgres://new-host'),
        } as never),
        Layer.succeed(Workspaces, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never)
      )
    )
  )
).runPromise(Connections)

const status = async (input: { version?: Date }) => {
  const result = await Effect.runPromise(
    connections.resolve('user', {
      id: '0190a000-0000-7000-8000-000000000001',
      ...input,
    })
  )
  return result.status
}

test.each([
  {
    expected: 'unchanged',
    input: { version: SERVER_VERSION },
    label: 'the version the server holds',
  },
  {
    expected: 'modified',
    input: { version: minutes(5) },
    label: 'a version from a clock that ran ahead',
  },
  {
    expected: 'modified',
    input: { version: minutes(-30) },
    label: 'a version a late replay replaced',
  },
  { expected: 'modified', input: {}, label: 'no version' },
] as const)('$label answers $expected', async ({ expected, input }) => {
  expect(await status(input)).toBe(expected)
})
