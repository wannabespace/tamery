import { expect, mock, test } from 'bun:test'

import type { ChatStream as ChatStreamTag } from '@tamery/ai/features'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'
import { CurrentSession } from '~/rpc/context'

import type { ChatPersist as ChatPersistTag } from '../../persist'

const steps: string[] = []
const ChatStream = Context.Service<never, never>()(
  'ai/ChatStream'
) as unknown as typeof ChatStreamTag
const ChatPersist = Context.Service<never, never>()(
  'chat/ChatPersist'
) as unknown as typeof ChatPersistTag
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../publishers', () => ({
  chatsPublisher: Effect.succeed({ publish: () => steps.push('publish') }),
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
    } as never),
    Layer.succeed(CurrentSession, { user: { id: 'user' } } as never),
    Layer.succeed(Publisher, {} as never)
  )
)

const { remove } = await import('./remove')

test('deleting a working chat stops its turn and its subagents before the delete', async () => {
  await runtime.runPromise(
    remove({ id: '0190a000-0000-7000-8000-000000000001' })
  )

  expect(steps.slice(0, 4).toSorted()).toEqual([
    'flag chat',
    'flag subagent',
    'stop chat',
    'stop subagent',
  ])
  expect(steps.slice(4)).toEqual(['delete', 'publish'])
})
