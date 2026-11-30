import { expect, mock, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'

const findFirst = mock()
const query = {
  insert: () => ({
    values: () => ({
      onConflictDoNothing: () => ({
        returning: () => Promise.resolve([]),
      }),
    }),
  }),
  query: {
    chats: { findFirst },
    connectionsResources: {
      findFirst: () => Promise.resolve({ connection: {}, name: 'fixture' }),
    },
  },
  select: () => ({
    from: () => ({ where: () => Promise.resolve([]) }),
  }),
}
mock.module('~/env', () => ({ env: {}, nodeEnv: 'test' }))
mock.module('~/lib/resend', () => ({ sendEmail: () => Promise.resolve(true) }))
mock.module('./publishers', () => ({ chatsPublisher: {} }))

const { ChatSession } = await import('./session')
const { mapTaggedErrors } = await import('~/orpc/errors')
const { SafeEntries } = await import('~/modules/safe-storage')

const chatSession = await ManagedRuntime.make(
  ChatSession.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Db, {
          transaction: (run) => run,
          use: (use) => Effect.promise(() => use(query as never)),
        }),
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
const ensureChat = () =>
  Effect.runPromise(
    mapTaggedErrors(chatSession.ensureChat(session), {
      errors: {},
    } as never)
  )

test('a concurrent chat insert requires a matching owner and resource', async () => {
  findFirst.mockResolvedValue(undefined)

  await expect(ensureChat()).rejects.toMatchObject({
    code: 'NOT_FOUND',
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
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({ parentChatId: 'parent', title: 'Stored title' })

  await expect(ensureChat()).resolves.toMatchObject({
    isSubagent: true,
    title: 'Stored title',
  })
})
