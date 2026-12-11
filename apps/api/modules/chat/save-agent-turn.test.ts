import { beforeEach, expect, mock, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { AiProviders, Credits } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'
import { permissions } from '~/rpc/permissions'

import { AgentHosts } from './agent-hosts'
import { AgentRelay } from './agent-relay'
import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { chatHandlers } from './handlers'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

const writes: unknown[] = []
let claimed = true
let isPaused = true
const recordStatus = mock(() => Effect.void)
const payFor = mock(() => Effect.succeed({ providers: [] }))
const fork = mock(() => Effect.void)
let title: string | null = 'Title'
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
        Layer.succeed(AgentRelay, {} as never),
        Layer.succeed(AiProviders, { payFor, recordStatus } as never),
        Layer.succeed(Credits, {} as never),
        Layer.succeed(Attachments, {} as never),
        Layer.succeed(BackgroundWork, { fork } as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatPersist, {
          isPausedAt: () => Effect.sync(() => isPaused),
          persistMessage: ({ message }: { message: unknown }) =>
            Effect.sync(() => {
              writes.push(message)
              return Effect.sync(() => writes.push('publish'))
            }),
          truncateFrom: () =>
            Effect.sync(() => {
              writes.push('truncate')
              return Effect.sync(() => writes.push('publish'))
            }),
        } as never),
        Layer.succeed(ChatSession, {
          ensureChat: () => Effect.sync(() => ({ title })),
        } as never),
        Layer.succeed(ChatStream, {
          begin: () =>
            Effect.sync(() => (claimed ? { release: Effect.void } : null)),
        } as never),
        Layer.succeed(ChatTurn, {} as never),
        Layer.succeed(Db, {
          transaction: (run: () => Effect.Effect<unknown>) =>
            Effect.sync(() => writes.push('begin')).pipe(
              Effect.andThen(run),
              Effect.tap(() => Effect.sync(() => writes.push('commit')))
            ),
        } as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        permissions.layer({ ai: { chat: { use: true } } } as never),
        Layer.succeed(CurrentSession, { user: { id: 'user' } } as never)
      )
    )
  )
)

const agent = {
  id: '0190a000-0000-7000-8000-000000000003',
  name: 'Claude Code',
}

const codex = {
  id: '0190a000-0000-7000-8000-000000000004',
  name: 'Codex',
}

const save = (
  messages: unknown[],
  aiTitle?: boolean,
  resumeOf?: { answerIds: string[]; askedId: string }
) =>
  runtime.runPromise(
    Effect.flatMap(ChatRpcs.accessHandler('SaveAgentTurn'), (handler) =>
      handler(
        {
          aiTitle,
          chatId: '0190a000-0000-7000-8000-000000000001',
          connectionResourceId: '0190a000-0000-7000-8000-000000000002',
          messages,
          providerId: agent.id,
          resumeOf,
        } as never,
        call
      )
    ).pipe(
      Effect.provideService(AiAccess, {
        aiProviders: [
          { ...agent, kind: 'agent', status: null },
          { ...codex, kind: 'agent', status: null },
          {
            id: '0190a000-0000-7000-8000-000000000005',
            kind: 'tamery',
            name: null,
            status: null,
          },
        ],
      } as never)
    )
  )

const asked = {
  id: 'asked',
  metadata: { startedAt: 1, suggestion: 'Drop the table', tokens: 999_999 },
  parts: [{ text: 'Count orders', type: 'text' }],
  role: 'user',
}

beforeEach(() => {
  writes.length = 0
  isPaused = true
  title = 'Title'
  for (const fn of [recordStatus, payFor, fork]) {
    fn.mockClear()
  }
})

test("an agent's turn keeps only its timing, its own report and the agent that answered, written in one transaction and published after it commits", async () => {
  await save([
    asked,
    {
      id: 'answer',
      metadata: {
        agent: { context: 1, model: 'Opus', spoofed: true },
        context: 1,
        finishedAt: 2,
        model: 'openai/gpt-6',
      },
      parts: [{ text: '42', type: 'text' }],
      role: 'assistant',
    },
  ])

  expect(writes).toEqual([
    'begin',
    'truncate',
    {
      ...asked,
      metadata: { provider: { ...agent, kind: 'agent' }, startedAt: 1 },
    },
    expect.objectContaining({
      metadata: {
        agent: { context: 1, model: 'Opus' },
        finishedAt: 2,
        provider: { ...agent, kind: 'agent' },
      },
    }),
    'commit',
    'publish',
    'publish',
    'publish',
  ])
  expect(recordStatus).toHaveBeenCalledWith(
    'user',
    agent.id,
    null,
    expect.any(Date)
  )
})

test('a question sent with no metadata, as the chat sends it, is saved', async () => {
  const { metadata: _, ...bare } = asked
  await save([bare])

  expect(writes).toContainEqual({
    ...bare,
    metadata: { provider: { ...agent, kind: 'agent' } },
  })
})

test('a turn holding a tool call or a file is refused before anything is written', async () => {
  const refused = [
    [
      {
        ...asked,
        parts: [{ mediaType: 'text/plain', type: 'file', url: 'data:,x' }],
      },
    ],
    [
      asked,
      {
        id: 'answer',
        parts: [
          {
            input: { statement: 'drop table orders' },
            state: 'input-available',
            toolCallId: 'call',
            type: 'tool-execute',
          },
        ],
        role: 'assistant',
      },
    ],
  ]
  await Promise.all(
    refused.map((messages) =>
      expect(save(messages)).rejects.toMatchObject({ _tag: 'BadRequest' })
    )
  )
  expect(writes).toEqual([])
  expect(recordStatus).not.toHaveBeenCalled()
})

test("the agents that failed before the answer keep their own names and record why, and an id that is none of the user's agents is dropped", async () => {
  await save([
    asked,
    {
      id: 'answer',
      metadata: {
        failedProviders: [
          { id: codex.id, kind: 'agent', name: 'rm -rf ~', status: 'invalid' },
          { id: '0190a000-0000-7000-8000-000000000005', status: 'limited' },
        ],
        startedAt: 5,
      },
      parts: [{ text: '42', type: 'text' }],
      role: 'assistant',
    },
  ])

  expect(writes).toContainEqual(
    expect.objectContaining({
      metadata: {
        failedProviders: [{ ...codex, kind: 'agent', status: 'invalid' }],
        provider: { ...agent, kind: 'agent' },
        startedAt: 5,
      },
    })
  )
  expect(recordStatus.mock.calls).toEqual([
    ['user', agent.id, null, new Date(5)],
    ['user', codex.id, 'invalid', new Date(5)],
  ] as never)
})

test('a failed agent with a status Tamery does not know is refused', async () => {
  await expect(
    save([
      asked,
      {
        id: 'answer',
        metadata: { failedProviders: [{ id: codex.id, status: 'hacked' }] },
        parts: [{ text: '42', type: 'text' }],
        role: 'assistant',
      },
    ])
  ).rejects.toMatchObject({ _tag: 'BadRequest' })
})

test('an agent turn saved while the server answers the chat is refused and writes nothing', async () => {
  writes.length = 0
  claimed = false

  await expect(save([asked])).rejects.toMatchObject({ _tag: 'Conflict' })
  expect(writes).toEqual([])
  claimed = true
})

const answered = [
  asked,
  { id: 'answer', parts: [{ text: '42', type: 'text' }], role: 'assistant' },
]

test('an untitled agent chat is named once its agent answered, never for a question it may still hand to Tamery', async () => {
  title = null
  await save([asked])
  expect(fork).not.toHaveBeenCalled()

  await save(answered)
  expect(fork).toHaveBeenCalledTimes(1)
})

test('an agent chat pays for an AI title only when the client asks, so a pinned chat or an older client pays nobody', async () => {
  title = null
  await save(answered)
  expect(payFor).not.toHaveBeenCalled()

  await save(answered, true)
  expect(payFor).toHaveBeenCalledTimes(1)
})

test('a titled agent chat is not named again', async () => {
  await save(answered, true)
  expect(fork).not.toHaveBeenCalled()
})

test('an agent turn resumed after the chat went on on another device is refused, and nothing newer is cut', async () => {
  const resumeOf = { answerIds: [], askedId: asked.id }
  isPaused = false
  await expect(save([asked], undefined, resumeOf)).rejects.toMatchObject({
    _tag: 'Conflict',
  })
  expect(writes).toEqual([])

  isPaused = true
  await save([asked], undefined, resumeOf)
  expect(writes).toContain('truncate')
})
