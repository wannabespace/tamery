import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const service = (key: string) => Context.Service<never, never>()(key)
const ChatStream = service('ai/ChatStream')
const AiProviders = service('billing/AiProviders')
const ChatPersist = service('chat/ChatPersist')
const ChatSession = service('chat/ChatSession')
const ChatTurn = service('chat/ChatTurn')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('~/modules/billing', () => ({ AiProviders }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../session', () => ({ ChatSession }))
mock.module('../../turn', () => ({ ChatTurn }))
const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
}))

const findFirst = mock()
let history: unknown[] = []
const payFor = mock(() => Effect.succeed({}))
const start = mock(() => Effect.succeed(null))
mock.module('~/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.mergeAll(
      Layer.succeed(Db, {
        transaction: (run) => run,
        use: (use) =>
          Effect.promise(() =>
            use({ query: { chats: { findFirst } } } as never)
          ),
      }),
      Layer.succeed(ChatStream, {
        resume: () => Effect.succeed(null),
      } as never),
      Layer.succeed(AiProviders, { payFor } as never),
      Layer.succeed(ChatPersist, {
        loadMessages: () => Effect.sync(() => history),
      } as never),
      Layer.succeed(ChatSession, {
        connection: () => Effect.succeed({ id: 'connection' }),
      } as never),
      Layer.succeed(ChatTurn, { start } as never)
    )
  ),
}))

const { attachStream } = await import('./attach-stream')

const attach = async () => {
  findFirst.mockResolvedValue({
    compactAt: null,
    connectionResourceId: 'resource',
    parentChatId: null,
    title: null,
  })
  payFor.mockClear()
  start.mockClear()
  const stream = await call(
    attachStream,
    { chatId: '0190a000-0000-7000-8000-000000000001' },
    {
      context: {
        'effect/context': await ManagedRuntime.make(
          permissions.layer({ ai: { chat: { use: true } } } as never)
        ).context(),
        user: { id: 'member' },
      } as never,
    }
  )
  return Array.fromAsync(stream)
}

test('a question a coding agent took never restarts on the server', async () => {
  history = [
    {
      id: 'asked',
      metadata: { provider: { id: 'agent', kind: 'agent', name: 'Codex' } },
      parts: [],
      role: 'user',
    },
  ]

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

test('a question no agent took restarts on the server', async () => {
  history = [{ id: 'asked', parts: [], role: 'user' }]

  await attach()
  expect(start).toHaveBeenCalledTimes(1)
})
