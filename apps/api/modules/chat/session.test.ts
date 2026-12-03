import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'
import { LegacyPublisher as Publisher } from '~/platform/legacy-publisher'

const findFirst = mock()
const query = {
  insert: () => ({
    values: () => ({
      onConflictDoNothing: () => ({
        returning: () => Effect.succeed([]),
      }),
    }),
  }),
  query: {
    chats: {
      findFirst: (config: unknown) => Effect.suspend(() => findFirst(config)),
    },
    connectionsResources: {
      findFirst: () => Effect.succeed({ connection: {}, name: 'fixture' }),
    },
  },
  select: () => ({
    from: () => ({ where: () => Effect.succeed([]) }),
  }),
}

const { ChatSession } = await import('./session')
const { SafeEntries } = await import('~/modules/safe-storage')

const chatSession = await ManagedRuntime.make(
  ChatSession.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Db, {
          ...query,
          transaction: (run: () => unknown) => run(),
        } as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        Layer.succeed(SafeEntries, {
          list: () => Effect.succeed([]),
        } as never)
      )
    )
  )
).runPromise(ChatSession)

const session = {
  chatId: 'chat',
  connectionResourceId: 'resource',
  userId: 'member',
}
const ensureChat = () => Effect.runPromise(chatSession.ensureChat(session))

test('a concurrent chat insert requires a matching owner and resource', async () => {
  findFirst.mockReturnValue(Effect.succeed(undefined))

  await expect(ensureChat()).rejects.toMatchObject({
    _tag: 'ChatNotFound',
  })
  expect(findFirst).toHaveBeenCalledTimes(2)
  expect(findFirst).toHaveBeenLastCalledWith({
    columns: {
      compactAt: true,
      parentChatId: true,
      title: true,
    },
    where: {
      connectionResourceId: { eq: session.connectionResourceId },
      id: { eq: session.chatId },
      userId: { eq: session.userId },
    },
  })
})

test('a concurrent insert for the same chat returns the stored metadata', async () => {
  findFirst
    .mockReturnValueOnce(Effect.succeed(undefined))
    .mockReturnValueOnce(
      Effect.succeed({ parentChatId: 'parent', title: 'Stored title' })
    )

  await expect(ensureChat()).resolves.toMatchObject({
    isSubagent: true,
    title: 'Stored title',
  })
})
