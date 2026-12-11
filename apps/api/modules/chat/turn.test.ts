import { beforeEach, expect, mock, test } from 'bun:test'

import { Context, Effect, Layer, ManagedRuntime } from 'effect'

const storeSuggestion = mock(() => Effect.void)
mock.module('./turn-extras', () => ({
  storeSuggestion,
  storeTitle: () => Effect.void,
}))

const release = mock(() => Promise.resolve())
const start = mock(() => Effect.succeed(null))
let claimed = true
let stopped = false
let picked: unknown = null
let compactedIds: string[] = []
let stored: unknown[] = []
let askedStopped = false
const recorded: [string, unknown, Date?][] = []
let onRecorded = () => {}
mock.module('@tamery/ai/server/features', () => ({
  afterCompaction: (history: { id: string }[]) =>
    history.filter(({ id }) => !compactedIds.includes(id)),
  ChatStream: Context.Service<never, never>()('ai/ChatStream'),
  compactMessages: mock(),
  generateChatTitle: mock(),
  generateNextPrompt: mock(),
  getCandidatesContext: () => 200_000,
  hasReadFiles: (messages: { id: string }[]) =>
    messages.some(({ id }) => id === 'read'),
  needsCompaction: () => false,
  pickChatModel: () => Effect.sync(() => picked),
}))
let streamFree = true
const hold = mock(() => Effect.sync(() => streamFree))
const releaseSlot = mock(() => Effect.void)
const markStopped = mock(() => Effect.void)

const { ChatStream } = await import('@tamery/ai/server/features')
const { AiProviders, Credits } = await import('~/modules/billing')
const { McpServers } = await import('~/modules/mcp-servers')
const { BackgroundWork } = await import('~/platform/background')
const { Attachments } = await import('./attachments')
const { ChatCompaction } = await import('./compaction')
const { ChatPersist } = await import('./persist')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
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
        Layer.succeed(AiProviders, {
          recordStatus: (
            _user: string,
            id: string,
            status: unknown,
            since: Date
          ) =>
            Effect.sync(() => {
              recorded.push(status ? [id, status] : [id, status, since])
              onRecorded()
            }),
        } as never),
        Layer.succeed(Credits, { hold, release: releaseSlot } as never),
        Layer.succeed(Attachments, {
          forModel: (messages: unknown) => Effect.succeed(messages),
        } as never),
        Layer.succeed(ChatCompaction, {
          get: () => Effect.succeed(null),
        } as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () => Effect.sync(() => stored),
          markStopped,
          persistMessage: () => Effect.succeed(Effect.void),
        } as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        Layer.succeed(Db, {
          query: {
            chatsMessages: {
              findFirst: () =>
                Effect.sync(() => ({ metadata: { stopped: askedStopped } })),
            },
          },
        } as never),
        Layer.succeed(McpServers, {
          chatTools: () =>
            Effect.succeed({ refreshStale: Effect.void, tools: [] }),
        } as never)
      )
    )
  )
).runPromise(ChatTurn)

const persistTurn = mock(() => Promise.resolve())
const tamery = { id: 'tamery-row', key: 'tamery', kind: 'tamery' }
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
const turn = (providers: unknown[] = [tamery], signal?: AbortSignal) =>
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
    }),
    { signal }
  )

beforeEach(() => {
  claimed = true
  stopped = false
  picked = null
  stored = [{ id: 'm1', parts: [], role: 'user' }]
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

  await expect(turn()).rejects.toMatchObject({ _tag: 'PaidCallsBusy' })
  expect(release).toHaveBeenCalledTimes(1)
  expect(persistTurn).not.toHaveBeenCalled()
})

test('an own-key turn takes no Tamery stream', async () => {
  await expect(turn([openRouter])).rejects.toMatchObject({
    _tag: 'ModelUnavailable',
  })
  expect(hold).not.toHaveBeenCalled()
  expect(persistTurn).toHaveBeenCalledTimes(1)
})

test('a busy Tamery stream leaves the turn to the next provider', async () => {
  streamFree = false

  await expect(turn([tamery, openRouter])).rejects.toMatchObject({
    _tag: 'ModelUnavailable',
  })
  expect(hold).toHaveBeenCalledTimes(1)
  expect(releaseSlot).not.toHaveBeenCalled()
  expect(persistTurn).toHaveBeenCalledTimes(1)
})

test('a setup that fails gives up the claim and the paid stream', async () => {
  await expect(turn()).rejects.toMatchObject({ _tag: 'ModelUnavailable' })
  expect(release).toHaveBeenCalledTimes(1)
  expect(releaseSlot).toHaveBeenCalledWith('user', 'turn')
  expect(start).not.toHaveBeenCalled()
})

test('a stop during setup pays for nothing more and flags only this turn', async () => {
  stopped = true

  expect(await turn()).toBeInstanceOf(ReadableStream)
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
  picked = [candidate(tamery)]
  streamFree = false

  await expect(turn([openAi, tamery])).rejects.toMatchObject({
    _tag: 'PaidCallsBusy',
  })
  expect(hold).toHaveBeenCalledTimes(1)
  expect(start).not.toHaveBeenCalled()
})

test('a step after a tool call starts with the provider that answered the step before', async () => {
  picked = [candidate(tamery), candidate(openRouter)]
  stored = [
    { id: 'm1', parts: [], role: 'user' },
    {
      id: 'm2',
      metadata: {
        failedProviders: [
          {
            id: 'tamery-row',
            kind: 'tamery',
            name: 'Tamery credits',
            status: 'limited',
          },
        ],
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
      failedProviders: [
        {
          id: 'tamery-row',
          kind: 'tamery',
          name: 'Tamery credits',
          status: 'limited',
        },
      ],
    })
  )
})

test('an answer the user stopped gets no paid suggestion', async () => {
  picked = [candidate(tamery)]
  const answer = {
    id: 'm2',
    parts: [{ text: 'Partial', type: 'text' }],
    role: 'assistant',
  }
  const finish = (input: {
    onFinish: (message: unknown) => Effect.Effect<void>
  }) => Effect.as(input.onFinish(answer), null)
  start.mockImplementationOnce(finish as never)
  askedStopped = true
  await turn()
  expect(storeSuggestion).not.toHaveBeenCalled()

  start.mockImplementationOnce(finish as never)
  askedStopped = false
  await turn()
  expect(storeSuggestion).toHaveBeenCalledTimes(1)
})

test('a continuation after Stop starts no step and gives the claim back', async () => {
  stored = [
    { id: 'm1', metadata: { stopped: true }, parts: [], role: 'user' },
    { id: 'm2', parts: [], role: 'assistant' },
  ]

  expect(await turn()).toBeInstanceOf(ReadableStream)
  expect(start).not.toHaveBeenCalled()
  expect(release).toHaveBeenCalledTimes(1)
  expect(releaseSlot).toHaveBeenCalledWith('user', 'turn')
})

test('a request aborted during setup still writes the turn and starts its answer', async () => {
  picked = [candidate(openRouter)]
  const request = new AbortController()
  persistTurn.mockImplementationOnce(() => {
    request.abort()
    return Bun.sleep(10)
  })

  await expect(turn([openRouter], request.signal)).rejects.toThrow()
  expect(start).toHaveBeenCalledTimes(1)
})

test("a provider failing records its status, never Tamery's, whose status the list keeps for credits", async () => {
  picked = [candidate(tamery), candidate(openAi)]
  recorded.length = 0
  const written = Promise.withResolvers<null>()
  onRecorded = () => written.resolve(null)
  start.mockImplementationOnce(((input: {
    onProviderFailed: (
      provider: unknown,
      error: unknown,
      status: string
    ) => void
  }) =>
    Effect.sync(() => {
      input.onProviderFailed(tamery, new Error('limit'), 'limited')
      input.onProviderFailed(openAi, new Error('limit'), 'limited')
      return null
    })) as never)

  await turn([tamery, openAi])
  await written.promise

  expect(recorded).toEqual([['openai-row', 'limited']])
})

test('an answer clears what its provider failed on earlier in the turn; a failed one clears nothing and gets no suggestion', async () => {
  picked = [candidate(openAi)]
  recorded.length = 0
  storeSuggestion.mockClear()
  const answer = {
    id: 'm2',
    metadata: { provider: { id: 'openai-row' } },
    parts: [{ text: 'Partial', type: 'text' }],
    role: 'assistant',
  }
  let failedAt = new Date()
  const finish = (hasFailed: boolean) =>
    ((input: {
      onFinish: (message: unknown, failed: boolean) => Effect.Effect<void>
    }) =>
      Effect.gen(function* finishTurn() {
        yield* Effect.promise(() => Bun.sleep(5))
        failedAt = new Date()
        yield* Effect.promise(() => Bun.sleep(5))
        yield* input.onFinish(answer, hasFailed)
        yield* Effect.promise(() => Bun.sleep(5))
        return null
      })) as never

  start.mockImplementationOnce(finish(true))
  await turn([openAi])
  expect(recorded).toEqual([])
  expect(storeSuggestion).not.toHaveBeenCalled()

  start.mockImplementationOnce(finish(false))
  await turn([openAi])
  expect(recorded).toEqual([['openai-row', null, expect.any(Date)]])
  expect(Number(recorded[0]?.[2])).toBeGreaterThan(Number(failedAt))
  expect(storeSuggestion).toHaveBeenCalledTimes(1)
})

test('a file read compaction folded into the summary still keeps web search off', async () => {
  picked = [candidate(tamery)]
  compactedIds = ['read']
  stored = [
    { id: 'read', parts: [], role: 'assistant' },
    { id: 'm1', parts: [], role: 'user' },
  ]
  await turn()
  compactedIds = []
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({
      messages: [expect.objectContaining({ id: 'm1' })],
      readFiles: true,
    })
  )
})
