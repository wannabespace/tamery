import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { ProviderFailure } from '@tamery/ai/errors'
import { Effect, Layer, ManagedRuntime, Option, Redacted } from 'effect'

import { Attachments } from '~/modules/chat/attachments'
import { ChatCompaction } from '~/modules/chat/compaction'
import { ChatPersist } from '~/modules/chat/persist'

const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
  paidAiMiddleware: passThrough,
}))
mock.module('~/orpc/permissions', () => ({
  requirePermissionMiddleware: () => passThrough,
}))

const previous = { summary: 'earlier', throughMessageId: 'old' }
const compactChat = mock()
const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(Attachments, {
      forModel: (history: unknown) => Effect.succeed(history),
    } as never),
    Layer.succeed(ChatCompaction, {
      compact: compactChat,
      get: () => Effect.succeed(previous),
    } as never),
    Layer.succeed(ChatPersist, {
      loadMessages: () => Effect.succeed([{ id: 'message' }]),
    } as never)
  )
)

const { compact } = await import('./compact')

const run = async () =>
  call(
    compact,
    { chatId: '0190a000-0000-7000-8000-000000000001' },
    {
      context: {
        'effect/context': await runtime.context(),
        payer: {
          answer: (
            _scope: unknown,
            attempt: (provider: unknown, telemetry: unknown) => unknown
          ) =>
            (attempt({ key: 'key' }, {}) as Effect.Effect<unknown>).pipe(
              Effect.map(Option.some)
            ),
        },
        user: { id: 'member' },
      } as never,
    }
  )

test('answers true when it wrote a new summary', async () => {
  compactChat.mockReturnValue(
    Effect.succeed({ summary: 'new', throughMessageId: 'message' })
  )
  expect(await run()).toBe(true)
})

test('answers false when nothing precedes the last question', async () => {
  compactChat.mockReturnValue(Effect.succeed(previous))
  expect(await run()).toBe(false)
})

test('a provider failure is an error, never a quiet success', async () => {
  compactChat.mockReturnValue(
    Effect.fail(
      new ProviderFailure({ cause: Redacted.make(null), type: 'server' })
    )
  )
  await expect(run()).rejects.toMatchObject({
    message: 'Compacting failed. Try again.',
  })
})
