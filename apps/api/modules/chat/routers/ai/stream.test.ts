import { expect, mock, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/features'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { Context, Effect, Fiber, Layer, ManagedRuntime, Stream } from 'effect'

import type { AiProviders as AiProvidersTag } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { AiAccess, CurrentSession, Payer } from '~/rpc/context'

import { Attachments } from '../../attachments'
import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'
import type { ChatTurn as ChatTurnTag } from '../../turn'

const AiProviders = Context.Service<never, never>()(
  'billing/AiProviders'
) as unknown as typeof AiProvidersTag
const ChatTurn = Context.Service<never, never>()(
  'chat/ChatTurn'
) as unknown as typeof ChatTurnTag
mock.module('~/modules/billing', () => ({ AiProviders }))
mock.module('../../turn', () => ({ ChatTurn }))

const { stream } = await import('./stream')

const anyPayer = { name: 'any' }
let pinnedPayer: unknown = null
const payFor = mock(() => Effect.sync(() => pinnedPayer))
const cancel = mock()
const answer = () =>
  new ReadableStream({ cancel, start: (chunks) => chunks.enqueue('chunk') })
const start = mock(() => Effect.sync((): ReadableStream | null => answer()))
const runtime = ManagedRuntime.make(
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
)

const answerStream = (
  providerId?: string,
  { aiProviders = [], subscription = null }: Record<string, unknown> = {}
) => {
  payFor.mockClear()
  start.mockClear()
  return stream({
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
  }).pipe(
    Stream.provideService(AiAccess, { aiProviders, subscription } as never),
    Stream.provideService(CurrentSession, { user: { id: 'member' } } as never),
    Stream.provideService(Payer, anyPayer as never)
  )
}

const send = (...args: Parameters<typeof answerStream>) =>
  runtime.runPromise(Stream.runHead(answerStream(...args)))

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
    _tag: 'PinnedProviderUnavailable',
    message: new PinnedProviderUnavailable().message,
  })
  expect(start).not.toHaveBeenCalled()
})

test('a chat pinned to Tamery credits that cannot pay asks for credits on Pro and for a plan on Free', async () => {
  pinnedPayer = null
  const aiProviders = [{ id: pinnedId, kind: 'tamery' }]

  await expect(
    send(pinnedId, { aiProviders, subscription: { id: 'pro' } })
  ).rejects.toMatchObject({ _tag: 'AiBudgetSpent' })
  await expect(send(pinnedId, { aiProviders })).rejects.toMatchObject({
    _tag: 'NoAiProvider',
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

  await expect(send()).rejects.toMatchObject({ _tag: 'Conflict' })
})

test('a client that leaves before the first chunk cancels the answer it was sent', async () => {
  cancel.mockClear()
  start.mockImplementationOnce(() =>
    Effect.succeed(new ReadableStream({ cancel }))
  )
  await runtime.runPromise(
    Effect.gen(function* leave() {
      const reading = yield* Effect.forkChild(Stream.runDrain(answerStream()))
      yield* Effect.sleep(10)
      yield* Fiber.interrupt(reading)
    })
  )

  expect(cancel).toHaveBeenCalledTimes(1)
})
