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
const agent = { id: 'agent', name: 'Claude Code' }
const ensureChat = (withAgent?: typeof agent) =>
  Effect.runPromise(
    mapTaggedErrors(chatSession.ensureChat({ ...session, agent: withAgent }), {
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
      agent: true,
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

test("a Tamery turn never runs in an agent's chat", async () => {
  findFirst.mockResolvedValueOnce({ agent, parentChatId: null, title: null })

  await expect(ensureChat()).rejects.toMatchObject({ code: 'NOT_FOUND' })
})

test("an agent's turn never lands in a Tamery chat", async () => {
  findFirst.mockResolvedValueOnce({
    agent: null,
    parentChatId: null,
    title: null,
  })

  await expect(ensureChat(agent)).rejects.toMatchObject({ code: 'NOT_FOUND' })
})

test("an agent's turn continues its own chat", async () => {
  findFirst.mockResolvedValueOnce({ agent, parentChatId: null, title: 'Fix' })

  await expect(ensureChat(agent)).resolves.toMatchObject({ title: 'Fix' })
})
