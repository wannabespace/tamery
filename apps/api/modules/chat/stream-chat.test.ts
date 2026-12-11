import { expect, mock, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { PinnedProviderUnavailable } from '@tamery/shared/errors/chat'
import { Effect, Fiber, Latch, Layer, ManagedRuntime, Stream } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { AiProviders, Credits } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

import { AgentHosts } from './agent-hosts'
import { AgentRelay } from './agent-relay'
import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { chatHandlers } from './handlers'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

const anyPayer = { name: 'any' }
let pinnedPayer: unknown = null
let unpinnedPayer: unknown = anyPayer
const payFor = mock((_access: unknown, pinned?: string) =>
  Effect.sync(() => (pinned ? pinnedPayer : unpinnedPayer))
)
const relayed = mock(({ failed }: { failed: unknown[] }) =>
  Effect.succeed<{ failed: unknown[]; stream: ReadableStream | null }>({
    failed,
    stream: null,
  })
)
const paidSlot = mock(() => Effect.void)
const recordStatus = mock((..._args: unknown[]) => Effect.void)
const cancel = mock()
const answer = () =>
  new ReadableStream({ cancel, start: (chunks) => chunks.enqueue('chunk') })
const start = mock(() => Effect.sync((): ReadableStream | null => answer()))
const call = {
  client: new Rpc.ServerClient(0),
  headers: Headers.empty,
  remoteParentSpan: undefined,
  requestId: RpcMessage.RequestId(0),
}

const runtime = ManagedRuntime.make(
  chatHandlers.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(AgentHosts, {} as never),
        Layer.succeed(AgentRelay, { answer: relayed } as never),
        Layer.succeed(AiProviders, { payFor, recordStatus } as never),
        Layer.succeed(Credits, { paidSlot } as never),
        Layer.succeed(Attachments, {} as never),
        Layer.succeed(BackgroundWork, {
          fork: (effect: Effect.Effect<void>) => effect,
        } as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatPersist, {
          isPausedAt: () => Effect.succeed(false),
        } as never),
        Layer.succeed(ChatSession, {
          ensureChat: () => Effect.succeed({}),
        } as never),
        Layer.succeed(ChatStream, {
          resume: () => Effect.succeed(null),
        } as never),
        Layer.succeed(ChatTurn, { start } as never),
        Layer.succeed(Db, {} as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never)
      )
    )
  )
)

const answerStream = (
  providerId?: string,
  {
    aiProviders = [],
    failedProviders,
    payer = anyPayer,
    resumeOf,
    subscription = null,
  }: Record<string, unknown> = {}
) => {
  unpinnedPayer = payer
  payFor.mockClear()
  paidSlot.mockClear()
  start.mockClear()
  return Stream.unwrap(
    Effect.map(ChatRpcs.accessHandler('StreamChat'), (handler) => {
      const result = handler(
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
          ...(resumeOf !== undefined && { resumeOf: resumeOf as never }),
          ...(failedProviders !== undefined && {
            failedProviders: failedProviders as never,
          }),
        },
        call
      )
      return Stream.isStream(result) ? result : Stream.die('queue')
    })
  ).pipe(
    Stream.provideService(AiAccess, { aiProviders, subscription } as never),
    Stream.provideService(CurrentSession, { user: { id: 'member' } } as never)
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

test('when every agent failed and no server provider pays, the refusal keeps its kind and names each agent and why', async () => {
  const agentId = '0190a000-0000-7000-8000-000000000004'
  const strangerId = '0190a000-0000-7000-8000-000000000005'
  recordStatus.mockClear()

  await expect(
    send(undefined, {
      aiProviders: [
        { id: agentId, kind: 'agent', name: 'Claude Code' },
        { id: pinnedId, kind: 'tamery' },
      ],
      failedProviders: [
        { id: agentId, status: 'invalid' },
        { id: strangerId, status: 'limited' },
      ],
      payer: null,
    })
  ).rejects.toMatchObject({
    _tag: 'NoAiProvider',
    message:
      'Claude Code isn’t signed in. None of your AI providers can answer here.',
  })
  expect(recordStatus.mock.calls).toEqual([
    ['member', agentId, 'invalid', expect.any(Date)],
  ])
  expect(start).not.toHaveBeenCalled()
})

test('a provider the window moved off at its limit reaches the turn named from the user row, Tamery credits never', async () => {
  const keyId = '0190a000-0000-7000-8000-000000000006'

  await send(undefined, {
    aiProviders: [
      { id: keyId, kind: 'openrouter', name: null },
      { id: pinnedId, kind: 'tamery' },
    ],
    failedProviders: [
      { id: keyId, status: 'limited' },
      { id: pinnedId, status: 'limited' },
    ],
  })

  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({
      failedProviders: [
        {
          id: keyId,
          kind: 'openrouter',
          name: 'OpenRouter',
          status: 'limited',
        },
      ],
    })
  )
})

test('an unpinned chat answers with every provider it has', async () => {
  await send()

  expect(payFor).toHaveBeenCalledWith(expect.anything(), undefined)
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({ payer: anyPayer })
  )
  expect(paidSlot).not.toHaveBeenCalled()
})

test('a user whose agent on another computer answers needs no provider Tamery can pay', async () => {
  relayed.mockImplementationOnce(({ failed }) =>
    Effect.succeed({ failed, stream: answer() })
  )

  await send(undefined, { payer: null })

  expect(payFor).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

test('a user with no providers of their own takes a paid slot for the turn', async () => {
  await send(undefined, { aiProviders: null })

  expect(paidSlot).toHaveBeenCalledWith('member')
  expect(start).toHaveBeenCalled()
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
  const read = Latch.makeUnsafe()
  start.mockImplementationOnce(() =>
    Effect.succeed(
      new ReadableStream(
        {
          cancel,
          pull: () => {
            read.openUnsafe()
            return Promise.withResolvers<undefined>().promise
          },
        },
        { highWaterMark: 0 }
      )
    )
  )
  await runtime.runPromise(
    Effect.gen(function* leave() {
      const reading = yield* Effect.forkChild(Stream.runDrain(answerStream()))
      yield* read.await
      yield* Fiber.interrupt(reading)
    })
  )

  expect(cancel).toHaveBeenCalledTimes(1)
})

test('a question resumed after the chat went on on another device is refused before it is stored, so nothing newer is cut', async () => {
  start.mockImplementationOnce(
    (data?: { persistTurn: Effect.Effect<void> }) =>
      Effect.as(data?.persistTurn ?? Effect.void, answer()) as never
  )

  await expect(
    send(undefined, { resumeOf: { answerIds: ['failed'], askedId: 'asked' } })
  ).rejects.toMatchObject({ _tag: 'Conflict' })
})
