import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'

const service = (key: string) => Context.Service<never, never>()(key)
const AiProviders = service('billing/AiProviders')
const Attachments = service('chat/Attachments')
const BackgroundWork = service('platform/BackgroundWork')
const ChatPersist = service('chat/ChatPersist')
const ChatSession = service('chat/ChatSession')
const ChatStream = service('ai/ChatStream')
const ChatTurn = service('chat/ChatTurn')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('~/modules/billing', () => ({ AiProviders }))
mock.module('~/platform/background', () => ({ BackgroundWork }))
mock.module('../../attachments', () => ({ Attachments }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../session', () => ({ ChatSession }))
mock.module('../../turn', () => ({ ChatTurn }))
const passThrough = os.middleware(({ next }) => next())
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
  paidAiMiddleware: passThrough,
}))
mock.module('~/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.mergeAll(
      Layer.succeed(AiProviders, {
        payFor: () => Effect.succeed(null),
      } as never),
      Layer.succeed(Attachments, {} as never),
      Layer.succeed(BackgroundWork, {} as never),
      Layer.succeed(ChatPersist, {} as never),
      Layer.succeed(ChatSession, {
        ensureChat: () => Effect.succeed({}),
      } as never),
      Layer.succeed(ChatTurn, {} as never)
    )
  ),
}))

const { stream } = await import('./stream')

const tamery = { id: '0190a000-0000-7000-8000-000000000003', kind: 'tamery' }

const send = async (subscription: object | null) =>
  Array.fromAsync(
    await call(
      stream,
      {
        chatId: '0190a000-0000-7000-8000-000000000001',
        connectionResourceId: '0190a000-0000-7000-8000-000000000002',
        messages: [
          {
            id: 'asked',
            parts: [{ text: 'Count orders', type: 'text' }],
            role: 'user',
          },
        ],
        providerId: tamery.id,
      },
      {
        context: {
          aiProviders: [tamery],
          'effect/context': await ManagedRuntime.make(
            permissions.layer({ ai: { chat: { use: true } } } as never)
          ).context(),
          payer: {},
          subscription,
          user: { id: 'member' },
        } as never,
      }
    )
  )

test('a chat pinned to Tamery credits that cannot pay asks for credits on Pro and for a plan on Free', async () => {
  await expect(send({ id: 'pro' })).rejects.toMatchObject({
    code: 'AI_BUDGET_SPENT',
  })
  await expect(send(null)).rejects.toMatchObject({ code: 'NO_AI_PROVIDER' })
})
