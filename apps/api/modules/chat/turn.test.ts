import { beforeEach, expect, mock, test } from 'bun:test'

import { Context, Effect, Layer, ManagedRuntime } from 'effect'

mock.module('~/env', () => ({ env: {}, nodeEnv: 'test' }))
mock.module('~/lib/resend', () => ({ sendEmail: () => Promise.resolve(true) }))
mock.module('./publishers', () => ({
  chatsMessagesPartsPublisher: { publish: mock() },
  chatsMessagesPublisher: { publish: mock() },
  chatsPublisher: { publish: mock() },
}))

const release = mock(() => Promise.resolve())
const start = mock(() => Effect.succeed(null))
let claimed = true
let stopped = false
mock.module('@tamery/ai/features', () => ({
  afterCompaction: (history: unknown) => history,
  ChatStream: Context.Service<never, never>()('ai/ChatStream'),
  compactMessages: mock(),
  generateChatTitle: mock(),
  generateNextPrompt: mock(),
  getCandidatesContext: () => 200_000,
  getProviderStatus: () => 'unavailable',
  needsCompaction: () => false,
  pickChatModel: () => Effect.succeed(null),
}))
let streamFree = true
const hold = mock(() => Effect.sync(() => streamFree))
const releaseSlot = mock(() => Effect.void)
const markStopped = mock(() => Effect.void)

const { ChatStream } = await import('@tamery/ai/features')
const { AiProviders, Credits } = await import('~/modules/billing')
const { mapTaggedErrors } = await import('~/orpc/errors')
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
        Layer.succeed(Attachments, {
          forModel: (messages: unknown) => Effect.succeed(messages),
        } as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () =>
            Effect.succeed([{ id: 'm1', parts: [], role: 'user' }]),
          markStopped,
        } as never),
        Layer.succeed(ChatSuggestion, { persist: mock() } as never),
        Layer.succeed(ChatTitle, { persist: mock() } as never)
      )
    )
  )
).runPromise(ChatTurn)

const persistTurn = mock(() => Promise.resolve())
const tamery = { key: 'tamery', kind: 'tamery' }
const openRouter = { key: { provider: 'openrouter' }, kind: 'openrouter' }
const turn = (providers: unknown[] = [tamery]) =>
  Effect.runPromise(
    mapTaggedErrors(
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
      }),
      { errors: {} } as never
    )
  )

beforeEach(() => {
  claimed = true
  stopped = false
  markStopped.mockClear()
  streamFree = true
  for (const fn of [release, start, hold, releaseSlot, persistTurn]) {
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
