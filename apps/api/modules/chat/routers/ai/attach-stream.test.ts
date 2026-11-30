import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const service = (key: string) => Context.Service<never, never>()(key)
const ChatStream = service('ai/ChatStream')
const AiKeys = service('billing/AiKeys')
const ChatSession = service('chat/ChatSession')
const ChatTurn = service('chat/ChatTurn')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('~/modules/billing', () => ({ AiKeys }))
mock.module('../../session', () => ({ ChatSession }))
mock.module('../../turn', () => ({ ChatTurn }))
const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
}))

const findFirst = mock()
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
      Layer.succeed(AiKeys, { payFor } as never),
      Layer.succeed(ChatSession, {
        connection: () => Effect.succeed({ id: 'connection' }),
      } as never),
      Layer.succeed(ChatTurn, { start } as never)
    )
  ),
}))

const { attachStream } = await import('./attach-stream')

test('an own-agent chat never restarts its unanswered question on Tamery', async () => {
  findFirst.mockResolvedValue({
    agent: { id: 'agent', name: 'Claude Code' },
    compactAt: null,
    connectionResourceId: 'resource',
    parentChatId: null,
    title: null,
  })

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

  expect(await Array.fromAsync(stream)).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})
