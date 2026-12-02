import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'

const ChatStream = Context.Service<never, never>()('ai/ChatStream')
const ChatPersist = Context.Service<never, never>()('chat/ChatPersist')
const ChatSession = Context.Service<never, never>()('chat/ChatSession')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../session', () => ({ ChatSession }))
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: os.middleware(({ next }) => next()),
  orpc: os.$context<{ user: { id: string } }>(),
}))

let stopped = false
const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    permissions.layer({ ai: { chat: { use: true } } } as never),
    Layer.succeed(ChatPersist, {
      isStopped: () => Effect.sync(() => stopped),
    } as never),
    Layer.succeed(ChatSession, {
      owned: () => Effect.succeed({ connectionResourceId: 'resource' }),
    } as never),
    Layer.succeed(ChatStream, {
      claimToolCall: () => Effect.succeed(true),
    } as never)
  )
)
mock.module('~/runtime', () => ({ runtime }))

const { claimToolCall } = await import('./claim-tool-call')

const claim = async (toolName: string, byUser: boolean) =>
  call(
    claimToolCall,
    {
      byUser,
      chatId: '0190a000-0000-7000-8000-000000000001',
      toolCallId: 'call-1',
      toolName,
      windowId: '0190a000-0000-7000-8000-000000000002',
    },
    {
      context: {
        'effect/context': await runtime.context(),
        user: { id: 'user' },
      } as never,
    }
  )

test('after Stop only the user takes a change or a question, while a read is still claimed', async () => {
  stopped = true

  expect(await claim('execute', false)).toBe(false)
  expect(await claim('ask_user', false)).toBe(false)
  expect(await claim('execute', true)).toBe(true)
  expect(await claim('query', false)).toBe(true)

  stopped = false
  expect(await claim('execute', false)).toBe(true)
})
