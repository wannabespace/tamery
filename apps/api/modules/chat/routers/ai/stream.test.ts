import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const service = (key: string) => Context.Service<never, never>()(key)
const ChatStream = service('ai/ChatStream')
const AiProviders = service('billing/AiProviders')
const Attachments = service('chat/Attachments')
const BackgroundWork = service('platform/BackgroundWork')
const ChatPersist = service('chat/ChatPersist')
const ChatSession = service('chat/ChatSession')
const ChatTurn = service('chat/ChatTurn')
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('~/modules/billing', () => ({ AiProviders }))
mock.module('~/platform/background', () => ({ BackgroundWork }))
mock.module('../../attachments', () => ({ Attachments }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../session', () => ({ ChatSession }))
mock.module('../../turn', () => ({ ChatTurn }))
const anyPayer = { name: 'any' }
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: os.middleware(({ next }) => next()),
  orpc: os.$context<{ user: { id: string } }>(),
  paidAiMiddleware: os.middleware(({ next }) =>
    next({ context: { payer: anyPayer } })
  ),
}))

let pinnedPayer: unknown = null
const payFor = mock(() => Effect.sync(() => pinnedPayer))
const noAnswer = async function* noAnswer() {}
const start = mock(() => Effect.succeed(noAnswer()))
mock.module('~/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.mergeAll(
      Layer.succeed(ChatStream, {
        resume: () => Effect.succeed(null),
      } as never),
      Layer.succeed(AiProviders, { payFor } as never),
      Layer.succeed(Attachments, {} as never),
      Layer.succeed(BackgroundWork, {} as never),
      Layer.succeed(ChatPersist, {} as never),
      Layer.succeed(Db, {} as never),
      Layer.succeed(ChatSession, {
        ensureChat: () => Effect.succeed({}),
      } as never),
      Layer.succeed(ChatTurn, { start } as never)
    )
  ),
}))

const { stream } = await import('./stream')

const send = async (
  providerId?: string,
  { aiProviders = [], subscription = null }: Record<string, unknown> = {}
) => {
  payFor.mockClear()
  start.mockClear()
  const chunks = await call(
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
      ...(providerId && { providerId }),
    },
    {
      context: {
        aiProviders,
        'effect/context': await ManagedRuntime.make(
          permissions.layer({ ai: { chat: { use: true } } } as never)
        ).context(),
        subscription,
        user: { id: 'member' },
      } as never,
    }
  )
  return Array.fromAsync(chunks)
}

const pinnedId = '0190a000-0000-7000-8000-000000000003'

test('a pinned chat pays only through its provider', async () => {
  pinnedPayer = { name: 'pinned' }
  await send(pinnedId)

  expect(payFor).toHaveBeenCalledWith(expect.anything(), pinnedId)
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({ payer: pinnedPayer })
  )
})

test('a pinned provider other than Tamery credits that cannot pay refuses the turn as unavailable, never as a spent budget', async () => {
  pinnedPayer = null

  await expect(send(pinnedId)).rejects.toMatchObject({
    code: 'MODEL_UNAVAILABLE',
    message: new PinnedProviderUnavailable().message,
  })
  expect(start).not.toHaveBeenCalled()
})

test('a chat pinned to Tamery credits that cannot pay asks for credits on Pro and for a plan on Free', async () => {
  pinnedPayer = null
  const aiProviders = [{ id: pinnedId, kind: 'tamery' }]

  await expect(
    send(pinnedId, { aiProviders, subscription: { id: 'pro' } })
  ).rejects.toMatchObject({ code: 'AI_BUDGET_SPENT' })
  await expect(send(pinnedId, { aiProviders })).rejects.toMatchObject({
    code: 'NO_AI_PROVIDER',
  })
})

test('an unpinned chat answers with every provider it has', async () => {
  await send()

  expect(payFor).not.toHaveBeenCalled()
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({ payer: anyPayer })
  )
})

test('a claim left by a dead instance gets the turn one more try, not a busy answer', async () => {
  start.mockImplementationOnce(() => Effect.succeed(null) as never)
  await send()

  expect(start).toHaveBeenCalledTimes(2)
})
