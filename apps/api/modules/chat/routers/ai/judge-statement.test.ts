import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { beforeEach, expect, mock, test } from 'bun:test'

import { call, os } from '@orpc/server'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { permissions } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const judge = mock(() => Effect.succeed({ approve: true }))
mock.module('@tamery/ai/features', () => ({
  afterCompaction: mock(),
  compactMessages: mock(),
  judgeStatement: judge,
}))
const query = {
  query: {
    chats: {
      findFirst: () => Promise.resolve({ connectionResourceId: 'resource' }),
    },
  },
}
let messages: unknown[] = []
mock.module('../../publishers', () => ({
  chatsMessagesPartsPublisher: {},
  chatsMessagesPublisher: {},
  chatsPublisher: {},
}))
mock.module('~/lib/redis', () => ({ redis: {} }))
mock.module('@orpc/ratelimit/redis', () => ({ RedisRateLimiter: mock() }))
const passThrough = os.middleware(({ next }) => next())
mock.module('@orpc/ratelimit', () => ({ ratelimit: () => passThrough }))
mock.module('~/modules/billing', () => ({
  isTamery: ({ kind }: { kind: string }) => kind === 'tamery',
}))
let providers: { key: unknown; kind: string }[] = [
  { key: 'tamery', kind: 'tamery' },
]
const payer = {
  answer: (attempt: (provider: unknown) => Effect.Effect<unknown> | null) =>
    providers.map(attempt).find((run) => run !== null) ?? Effect.succeed(null),
  recordJev: () => mock(),
  telemetry: () => ({}),
}
mock.module('~/orpc', () => ({
  aiPermissionsMiddleware: passThrough,
  orpc: os.$context<{ user: { id: string } }>(),
  paidAiMiddleware: os.middleware(({ next }) => next({ context: { payer } })),
}))

const { ChatPersist } = await import('../../persist')
const { ChatSession } = await import('../../session')
const { judgeStatement } = await import('./judge-statement')

const services = await ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(Db, {
      transaction: (run) => run,
      use: (use) => Effect.promise(() => use(query as never)),
    }),
    Layer.succeed(ChatPersist, {
      loadMessages: () => Effect.sync(() => messages),
    } as never),
    Layer.succeed(ChatSession, {
      connection: () => Effect.succeed({ id: 'connection', type: 'postgres' }),
    } as never),
    permissions.layer({ ai: { chat: { use: true } } } as never)
  )
).context()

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
  call(
    judgeStatement,
    { chatId, toolCallId: 'call-1' },
    { context: { 'effect/context': services, user: { id: 'user' } } as never }
  )

beforeEach(() => {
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
