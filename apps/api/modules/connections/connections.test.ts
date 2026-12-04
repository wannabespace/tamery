import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

import { EncryptionKeys, Workspaces } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { LegacyPublisher as Publisher } from '~/platform/legacy-publisher'

const SERVER_VERSION = new Date(Date.UTC(2026, 0, 1, 10, 30))
const minutes = (offset: number) =>
  new Date(SERVER_VERSION.getTime() + offset * 60_000)

const query = {
  query: {
    connections: {
      findFirst: () =>
        Effect.succeed({
          connectionString: 'encrypted',
          isPasswordExists: true,
          updatedAt: SERVER_VERSION,
          workspaceId: 'workspace',
        }),
    },
  },
}

let locking: Effect.Effect<unknown> = Effect.void
let committing: Effect.Effect<unknown> = Effect.void
const revokeNonEditorShares = mock(() => Effect.void)

const rows = (result: Effect.Effect<unknown>): object => ({
  [Symbol.iterator]: () => result[Symbol.iterator](),
  for: () => rows(locking),
  from: () => rows(result),
  set: () => rows(result),
  where: () => rows(result),
})

beforeEach(() => {
  locking = Effect.succeed([{ connectionString: null, workspaceId: 'source' }])
  committing = Effect.void
  revokeNonEditorShares.mockClear()
})

const { Connections } = await import('./connections')
const connections = await ManagedRuntime.make(
  Connections.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        BackgroundWork.layer,
        Layer.succeed(Db, {
          ...query,
          select: () => rows(Effect.succeed([])),
          transaction: (run: () => Effect.Effect<unknown>) =>
            run().pipe(Effect.tap(() => committing)),
          update: () => rows(Effect.succeed([])),
        } as never),
        Layer.succeed(EncryptionKeys, {
          decrypt: () => Effect.succeed('postgres://new-host'),
          getLocked: () => Effect.succeed('key'),
        } as never),
        Layer.succeed(Workspaces, {
          isEditor: () => Effect.succeed(true),
          memberIds: () => Effect.succeed([]),
          publishToUsers: () => Effect.void,
          revokeNonEditorShares,
        } as never),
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

const move = (signal: AbortSignal) =>
  Effect.runPromise(
    connections.move('user', { id: 'connection', workspaceId: 'target' }),
    { signal }
  )

test('a move cancelled while it commits still revokes shares in its target workspace', async () => {
  const reached = Promise.withResolvers<boolean>()
  const commit = Promise.withResolvers<boolean>()
  committing = Effect.promise(() => {
    reached.resolve(true)
    return commit.promise
  })
  const controller = new AbortController()
  const moving = move(controller.signal)
  await reached.promise
  controller.abort()
  commit.resolve(true)

  await expect(moving).rejects.toBeDefined()
  expect(revokeNonEditorShares).toHaveBeenCalledWith('target')
})

test('a move cancelled while it waits for the row lock gives up', async () => {
  const waiting = Promise.withResolvers<boolean>()
  locking = Effect.sync(() => waiting.resolve(true)).pipe(
    Effect.andThen(Effect.never)
  )
  const controller = new AbortController()
  const moving = move(controller.signal)
  await waiting.promise
  controller.abort()

  await expect(moving).rejects.toBeDefined()
  expect(revokeNonEditorShares).not.toHaveBeenCalled()
})
