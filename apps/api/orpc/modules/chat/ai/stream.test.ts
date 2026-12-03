import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { ChatStream } from '@tamery/ai/features'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Attachments } from '~/modules/chat/attachments'
import { ChatPersist } from '~/modules/chat/persist'
import { ChatSession } from '~/modules/chat/session'
import { ChatTurn } from '~/modules/chat/turn'
import { permissions } from '~/orpc/permissions'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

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
const cancel = mock()
const answer = () => new ReadableStream({ cancel })
const start = mock(() => Effect.sync((): ReadableStream | null => answer()))
const services = await ManagedRuntime.make(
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
    Layer.succeed(ChatTurn, { start } as never),
    permissions.layer({ ai: { chat: { use: true } } } as never)
  )
).context()

const { stream } = await import('./stream')

const send = (
  providerId?: string,
  { aiProviders = [], subscription = null }: Record<string, unknown> = {}
) => {
  payFor.mockClear()
  start.mockClear()
  return call(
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
        'effect/context': services,
        subscription,
        user: { id: 'member' },
      } as never,
    }
  )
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

test('a chat already answering refuses the send before any stream opens', async () => {
  start
    .mockImplementationOnce(() => Effect.succeed(null))
    .mockImplementationOnce(() => Effect.succeed(null))

  await expect(send()).rejects.toMatchObject({ code: 'CONFLICT' })
})

test('a client that leaves before the first chunk cancels the answer it was sent', async () => {
  cancel.mockClear()
  const answered = await send()

  await answered.return?.()
  expect(cancel).toHaveBeenCalledTimes(1)
})
