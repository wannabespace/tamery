import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'

const steps: string[] = []
const ChatStream = Context.Service<never, never>()('ai/ChatStream')
const ChatPersist = Context.Service<never, never>()('chat/ChatPersist')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('~/modules/chat/persist', () => ({ ChatPersist }))
mock.module('~/modules/chat/publishers', () => ({
  chatsPublisher: Effect.succeed({ publish: () => steps.push('publish') }),
}))
mock.module('~/orpc', () => ({
  authMiddleware: os.middleware(({ next }) => next()),
  orpc: os.$context<{ user: { id: string } }>(),
}))
const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(Db, {
      delete: () => ({
        where: () => Effect.sync(() => steps.push('delete')),
      }),
      select: () => ({
        from: () => ({
          where: () => Effect.succeed([{ id: 'chat' }, { id: 'subagent' }]),
        }),
      }),
    } as never),
    Layer.succeed(ChatPersist, {
      markStopped: ({ chatId }: { chatId: string }) =>
        Effect.sync(() => steps.push(`flag ${chatId}`)),
    } as never),
    Layer.succeed(ChatStream, {
      stop: (chatId: string) => Effect.sync(() => steps.push(`stop ${chatId}`)),
    } as never)
  )
)
mock.module('~/runtime', () => ({ runtime }))

const { remove } = await import('./remove')

test('deleting a working chat stops its turn and its subagents before the delete', async () => {
  await call(
    remove,
    { id: '0190a000-0000-7000-8000-000000000001' },
    {
      context: {
        'effect/context': await runtime.context(),
        user: { id: 'user' },
      } as never,
    }
  )

  expect(steps.slice(0, 4).toSorted()).toEqual([
    'flag chat',
    'flag subagent',
    'stop chat',
    'stop subagent',
  ])
  expect(steps.slice(4)).toEqual(['delete', 'publish'])
})
