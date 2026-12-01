import { beforeEach, expect, mock, test } from 'bun:test'

import { FreeChatSpent } from '@tamery/shared/errors/billing'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

mock.module('./publishers', () => ({
  chatsMessagesPartsPublisher: { publish: mock() },
  chatsMessagesPublisher: { publish: mock() },
  chatsPublisher: { publish: mock() },
}))

const release = mock(() => Promise.resolve())
const start = mock(() => Effect.succeed(null))
let claimed = true
let stopped = false
let picked: unknown = null
let stored: unknown[] = []
mock.module('@tamery/ai/features', () => ({
  afterCompaction: (history: unknown) => history,
  ChatStream: Context.Service<never, never>()('ai/ChatStream'),
  compactMessages: mock(),
  generateChatTitle: mock(),
  generateNextPrompt: mock(),
  getCandidatesContext: () => 200_000,
  getProviderStatus: () => 'unavailable',
  needsCompaction: () => false,
  pickChatModel: () => Effect.sync(() => picked),
}))
let streamFree = true
const hold = mock(() => Effect.sync(() => streamFree))
const releaseSlot = mock(() => Effect.void)
const markStopped = mock(() => Effect.void)
let freeLeft = true
const giveBack = mock(() => {})
const takeFreeChat = mock(() =>
  freeLeft
    ? Effect.succeed(Effect.sync(giveBack))
    : Effect.fail(new FreeChatSpent('used'))
)

const { ChatStream } = await import('@tamery/ai/features')
const { AiProviders, Credits, Usage } = await import('~/modules/billing')
const { BackgroundWork } = await import('~/platform/background')
const { Attachments } = await import('./attachments')
const { ChatCompaction } = await import('./compaction')
const { ChatPersist } = await import('./persist')
const { ChatSuggestion } = await import('./suggestion')
const { ChatTitle } = await import('./title')
const { ChatTurn } = await import('./turn')

const turns = await ManagedRuntime.make(
  ChatTurn.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        BackgroundWork.layer,
        Layer.succeed(ChatStream, {
          begin: () =>
            Effect.sync(() =>
              claimed
                ? {
                    id: 'turn',
                    release: Effect.promise(release),
                    start,
                    stopped: Effect.sync(() => stopped),
                  }
                : null
            ),
        } as never),
        Layer.succeed(AiProviders, {} as never),
        Layer.succeed(Credits, { hold, release: releaseSlot } as never),
        Layer.succeed(Usage, { takeFreeChat } as never),
        Layer.succeed(Attachments, {
          forModel: (messages: unknown) => Effect.succeed(messages),
        } as never),
        Layer.succeed(ChatCompaction, {
          get: () => Effect.succeed(null),
        } as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () => Effect.sync(() => stored),
          markStopped,
        } as never),
        Layer.succeed(ChatSuggestion, { persist: mock() } as never),
        Layer.succeed(ChatTitle, { persist: mock() } as never)
      )
    )
  )
).runPromise(ChatTurn)

const persistTurn = mock(() => Promise.resolve())
const tamery = { id: 'tamery-row', key: 'tamery', kind: 'tamery' }
const freeTamery = { ...tamery, free: true }
const openRouter = {
  id: 'openrouter-row',
  key: { provider: 'openrouter' },
  kind: 'openrouter',
}
const openAi = { id: 'openai-row', key: { provider: 'openai' }, kind: 'openai' }
const candidate = (provider: unknown) => ({
  effort: 'medium',
  model: 'anthropic/claude-sonnet-5.5',
  provider,
})
const turn = (providers: unknown[] = [tamery]) =>
  Effect.runPromise(
    turns.start({
      chat: { isSubagent: false, title: 'Title' } as never,
      chatId: 'chat',
      payer: {
        providers,
        recordJev: () => mock(),
        telemetry: () => ({}),
      } as never,
      persistTurn: Effect.promise(persistTurn),
      settings: {},
      userId: 'user',
    })
  )

beforeEach(() => {
  claimed = true
  stopped = false
  picked = null
  stored = [{ id: 'm1', parts: [], role: 'user' }]
  markStopped.mockClear()
  streamFree = true
  freeLeft = true
  for (const fn of [
    release,
    start,
    hold,
    releaseSlot,
    persistTurn,
    giveBack,
    takeFreeChat,
  ]) {
    fn.mockClear()
  }
})

test('a turn that loses the claim writes and pays for nothing', async () => {
  claimed = false

  expect(await turn()).toBeNull()
  expect(persistTurn).not.toHaveBeenCalled()
  expect(hold).not.toHaveBeenCalled()
})

test('a Tamery-paid turn past the streams at once gives the claim back before writing', async () => {
  streamFree = false

  await expect(turn()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
  expect(release).toHaveBeenCalledTimes(1)
  expect(persistTurn).not.toHaveBeenCalled()
})

test('an own-key turn takes no Tamery stream', async () => {
  await expect(turn([openRouter])).rejects.toMatchObject({
    code: 'MODEL_UNAVAILABLE',
  })
  expect(hold).not.toHaveBeenCalled()
  expect(persistTurn).toHaveBeenCalledTimes(1)
})

test('a busy Tamery stream leaves the turn to the next provider', async () => {
  streamFree = false

  await expect(turn([tamery, openRouter])).rejects.toMatchObject({
    code: 'MODEL_UNAVAILABLE',
  })
  expect(hold).toHaveBeenCalledTimes(1)
  expect(releaseSlot).not.toHaveBeenCalled()
  expect(persistTurn).toHaveBeenCalledTimes(1)
})

test('a setup that fails gives up the claim and the paid stream', async () => {
  await expect(turn()).rejects.toMatchObject({ code: 'MODEL_UNAVAILABLE' })
  expect(release).toHaveBeenCalledTimes(1)
  expect(releaseSlot).toHaveBeenCalledWith('user', 'turn')
  expect(start).not.toHaveBeenCalled()
})

test('a stop during setup pays for nothing more and flags only this turn', async () => {
  stopped = true

  expect(await turn()).toBeNull()
  expect(persistTurn).toHaveBeenCalledTimes(1)
  expect(release).toHaveBeenCalledTimes(1)
  expect(releaseSlot).toHaveBeenCalledWith('user', 'turn')
  expect(markStopped).toHaveBeenCalledWith({
    chatId: 'chat',
    messageId: 'm1',
    userId: 'user',
  })
  expect(start).not.toHaveBeenCalled()
})

test('Tamery answering first takes its paid slot even when another provider leads the list', async () => {
  picked = { auto: false, candidates: [candidate(tamery)] }
  streamFree = false

  await expect(turn([openAi, tamery])).rejects.toMatchObject({
    code: 'TOO_MANY_REQUESTS',
  })
  expect(hold).toHaveBeenCalledTimes(1)
  expect(start).not.toHaveBeenCalled()
})

test('a step after a tool call starts with the provider that answered the step before', async () => {
  picked = {
    auto: true,
    candidates: [candidate(tamery), candidate(openRouter)],
  }
  stored = [
    { id: 'm1', parts: [], role: 'user' },
    {
      id: 'm2',
      metadata: {
        fellBackFrom: ['Tamery credits'],
        provider: {
          id: 'openrouter-row',
          kind: 'openrouter',
          name: 'OpenRouter',
        },
      },
      parts: [],
      role: 'assistant',
    },
  ]

  await turn([tamery, openRouter])
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({
      candidates: [candidate(openRouter), candidate(tamery)],
      fellBackFrom: ['Tamery credits'],
    })
  )
})

test('a free turn takes a free reply, never a paid slot, and gives it back when setup fails', async () => {
  await expect(turn([freeTamery])).rejects.toMatchObject({
    code: 'MODEL_UNAVAILABLE',
  })
  expect(takeFreeChat).toHaveBeenCalledWith('user')
  expect(hold).not.toHaveBeenCalled()
  expect(releaseSlot).not.toHaveBeenCalled()
  expect(giveBack).toHaveBeenCalledTimes(1)
})

test('a spent free allowance answers the spent budget before writing', async () => {
  freeLeft = false

  await expect(turn([freeTamery])).rejects.toMatchObject({
    code: 'AI_BUDGET_SPENT',
    message: expect.stringContaining('free AI replies'),
  })
  expect(release).toHaveBeenCalledTimes(1)
  expect(persistTurn).not.toHaveBeenCalled()
})

test('a spent free allowance leaves the turn to the user own provider', async () => {
  freeLeft = false
  picked = { auto: false, candidates: [candidate(openRouter)] }
  start.mockImplementationOnce(() => Effect.succeed('stream' as never))

  expect(await turn([freeTamery, openRouter])).toBe('stream' as never)
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({ candidates: [candidate(openRouter)] })
  )
})

test('an answered free reply keeps its count', async () => {
  picked = { auto: false, candidates: [candidate(freeTamery)] }
  start.mockImplementationOnce(() => Effect.succeed('stream' as never))

  expect(await turn([freeTamery])).toBe('stream' as never)
  expect(takeFreeChat).toHaveBeenCalledTimes(1)
  expect(giveBack).not.toHaveBeenCalled()
})

test('a free reply the provider fails is given back once', async () => {
  picked = { auto: false, candidates: [candidate(freeTamery)] }
  start.mockImplementationOnce(((options: {
    admit: (provider: unknown) => Effect.Effect<boolean>
    onProviderFailed: (provider: unknown, error: Error) => void
  }) =>
    Effect.gen(function* failingProvider() {
      yield* options.admit(freeTamery)
      options.onProviderFailed(freeTamery, new Error('down'))
      options.onProviderFailed(freeTamery, new Error('down'))
      return 'stream' as never
    })) as never)

  expect(await turn([freeTamery])).toBe('stream' as never)
  await Bun.sleep(10)
  expect(giveBack).toHaveBeenCalledTimes(1)
})
