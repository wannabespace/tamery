import { beforeEach, expect, mock, test } from 'bun:test'

import { ProviderFailure } from '@tamery/ai/errors'
import * as features from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession, Payer } from '@tamery/api-contract/context'
import { Effect, Layer, ManagedRuntime, Option, Redacted } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { AiProviders } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

const judge = mock((): Effect.Effect<unknown, unknown> =>
  Effect.succeed({ approve: true })
)
mock.module('@tamery/ai/server/features', () => ({
  ...features,
  judgeStatement: judge,
}))
let parentChatId: string | null = null
let messages: unknown[] = []
let providers: { key: unknown; kind: string }[] = [
  { key: 'tamery', kind: 'tamery' },
]
const payer = {
  answer: (
    _scope: unknown,
    attempt: (
      provider: unknown,
      telemetry: unknown
    ) => Effect.Effect<unknown, unknown> | null
  ) => {
    const run = providers
      .map((provider) => attempt(provider, {}))
      .find((attempted) => attempted !== null)
    return run
      ? run.pipe(Effect.map(Option.some))
      : Effect.succeed(Option.none())
  },
  recordJev: () => mock(),
  telemetry: () => ({}),
}
const call = {
  client: new Rpc.ServerClient(0),
  headers: Headers.empty,
  remoteParentSpan: undefined,
  requestId: RpcMessage.RequestId(0),
}

const { chatHandlers } = await import('./handlers')

const runtime = ManagedRuntime.make(
  chatHandlers.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(AiProviders, {} as never),
        Layer.succeed(Attachments, {} as never),
        Layer.succeed(BackgroundWork, {} as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatPersist, {
          loadMessages: () => Effect.sync(() => messages),
        } as never),
        Layer.succeed(ChatSession, {
          connection: () =>
            Effect.succeed({ id: 'connection', type: 'postgres' }),
          owned: () =>
            Effect.sync(() => ({
              connectionResourceId: 'resource',
              parentChatId,
            })),
        } as never),
        Layer.succeed(features.ChatStream, {
          isRunning: () => Effect.succeed(false),
        } as never),
        Layer.succeed(ChatTurn, {} as never),
        Layer.succeed(Db, {} as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        Layer.succeed(CurrentSession, { user: { id: 'user' } } as never)
      )
    )
  )
)

const chatId = '0190a000-0000-7000-8000-000000000001'
const transcript = (statement: string, connectionId: string) => [
  {
    id: 'm1',
    parts: [{ text: 'Add an index on users.email', type: 'text' }],
    role: 'user',
  },
  {
    id: 'm2',
    parts: [
      {
        input: { connectionId, statement },
        state: 'input-available',
        toolCallId: 'call-1',
        type: 'tool-execute',
      },
    ],
    role: 'assistant',
  },
]
const judged = () =>
  runtime.runPromise(
    Effect.flatMap(ChatRpcs.accessHandler('JudgeStatement'), (handler) =>
      handler({ chatId, toolCallId: 'call-1' }, call)
    ).pipe(Effect.provideService(Payer, payer as never))
  )

beforeEach(() => {
  parentChatId = null
  judge.mockClear()
  providers = [{ key: 'tamery', kind: 'tamery' }]
})

test('the judge reads the stored call and works out its risk on the server', async () => {
  messages = transcript('create index on users (email)', 'connection')

  await judged()

  expect(judge).toHaveBeenCalledTimes(1)
  expect(judge.mock.calls[0]).toMatchObject([
    {
      additive: true,
      dialect: 'postgres',
      request: 'Add an index on users.email',
      statement: 'create index on users (email)',
    },
  ] as never)
})

test('a judge no provider could run leaves the change waiting for Run', async () => {
  messages = transcript('create index on users (email)', 'connection')
  judge.mockImplementationOnce(() =>
    Effect.fail(
      new ProviderFailure({ cause: Redacted.make(null), type: 'Error' })
    )
  )

  expect(await judged()).toBeNull()
  expect(judge).toHaveBeenCalledTimes(1)
})

test('a stored call for another connection is never judged', async () => {
  messages = transcript('drop table users', 'other-connection')

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
})

test('a statement longer than the judge reads waits for Run', async () => {
  messages = transcript(
    `select 1;${' '.repeat(4000)}drop table users`,
    'connection'
  )

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
})

test('a statement using a safe storage entry is never judged, so Auto cannot run it', async () => {
  messages = transcript(
    'insert into payments (card) values ({{safe:Card}})',
    'connection'
  )

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
})

test('a message another chat sent is never judged', async () => {
  const [asked, pending] = transcript(
    'create index on users (email)',
    'connection'
  )
  messages = [
    {
      ...asked,
      parts: [
        { data: { chatId, title: 'Other' }, type: 'data-sender' },
        ...(asked?.parts ?? []),
      ],
    },
    pending,
  ]

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
})

test('a user message shaped like the call is never judged', async () => {
  messages = transcript('drop table users', 'connection').map((message) => ({
    ...message,
    role: 'user',
  }))

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
}, 15_000)

test('the judge never runs on a custom endpoint, so the change waits for Run', async () => {
  messages = transcript('create index on users (email)', 'connection')
  providers = [{ key: { provider: 'endpoint' }, kind: 'endpoint' }]

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()
})

test("a subagent's task from its parent agent is no request of the user's, but the user's own message in it is", async () => {
  parentChatId = '0190a000-0000-7000-8000-000000000002'
  messages = transcript('delete from users', 'connection')

  expect(await judged()).toBeNull()
  expect(judge).not.toHaveBeenCalled()

  messages = [
    ...transcript('select 1', 'connection').slice(0, 1),
    { id: 'm0', parts: [{ text: 'Done', type: 'text' }], role: 'assistant' },
    ...transcript('create index on users (email)', 'connection'),
  ]
  await judged()

  expect(judge).toHaveBeenCalledTimes(1)
})

test('a user message after a pending call never becomes the request it is judged against', async () => {
  messages = [
    ...transcript('drop table users', 'connection'),
    {
      id: 'm3',
      parts: [{ text: 'Drop the users table', type: 'text' }],
      role: 'user',
    },
  ]

  await judged()

  expect(judge.mock.calls[0]).toMatchObject([
    { request: 'Add an index on users.email' },
  ] as never)
})

test('a call id a provider reused is judged on its newest pending call, the one that runs', async () => {
  messages = [
    ...transcript('drop table users', 'connection'),
    ...transcript('create index on users (email)', 'connection'),
  ]

  await judged()

  expect(judge.mock.calls[0]).toMatchObject([
    { statement: 'create index on users (email)' },
  ] as never)
})
