import { beforeEach, expect, mock, setSystemTime, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { AUTO_MODEL } from '@tamery/ai/models/settings'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'

Object.assign(globalThis, { window: { electron: {} } })
const { getPinnedProvider } = await import('../stores')
let picked: string = AUTO_MODEL
let pins: Record<string, string> = {}
mock.module('../stores', () => ({
  approvalModeValue: { get: () => 'ask' },
  chatModelOptionsValue: { get: () => ({}) },
  chatModelValue: { get: () => picked },
  chatProviderPinsValue: { get: () => pins },
  getPinnedProvider: (list: { id: string }[], chatId: string) =>
    getPinnedProvider(list, chatId, pins),
  unreadChatsValue: { set: () => {} },
}))

const agentRow = {
  agentId: 'claude',
  enabled: true,
  family: 'Claude',
  id: 'agent-row',
  kind: 'agent',
  name: 'Claude Code',
  status: null,
}
const tameryRow = {
  agentId: null,
  enabled: true,
  family: null,
  id: 'tamery-row',
  kind: 'tamery',
  name: null,
  status: null,
}
let providers: unknown[] = []
let agents: unknown[] = []
const models = [
  { provider: 'Claude', series: 'anthropic/claude-sonnet' },
  { provider: 'OpenAI', series: 'openai/gpt-sol' },
]
mock.module('~/core/user/ai-providers', () => ({
  aiProvidersQueryOptions: { queryKey: ['providers'] },
  isChatBlockError: () => false,
}))
mock.module('~/core/user/mcp-servers', () => ({
  getLocalMcpTools: () => Promise.resolve([]),
}))
mock.module('../folder/folder', () => ({
  localChangesHost: null,
  getFolder: () => Effect.succeed(null),
}))
mock.module('../agent/agents', () => ({
  AGENT_REACH_HINT: 'Open Tamery there.',
  findAgentPlaces: Effect.sync(
    () =>
      new Map(
        (agents as { id: string; place?: object }[]).map(({ id, place }) => [
          id,
          place ?? { kind: 'here' },
        ])
      )
  ),
}))
mock.module('~/core/runtime/machine/machine', () => ({ machine: {} }))
let catalogFails = false
const catalogReads: string[][] = []
mock.module('../model/chat-models', () => ({
  chatModelsQuery: (agentIds: string[]) => ({
    queryKey: ['models', agentIds],
  }),
}))
let cachesProviders = false
let cachedProviders: unknown[] | null = null
let providersInvalid = false
mock.module('~/core/api/query-client', () => ({
  queryClient: {
    invalidateQueries: ({ queryKey }: { queryKey: string[] }) => {
      providersInvalid ||= queryKey[0] === 'providers'
      return Promise.resolve()
    },
    query: ({
      queryKey: [key, agentIds],
      staleTime,
    }: {
      queryKey: [string, string[]]
      staleTime?: number | 'static'
    }) => {
      if (key === 'providers' && cachesProviders) {
        if (!cachedProviders || (providersInvalid && staleTime !== 'static')) {
          cachedProviders = providers
          providersInvalid = false
        }
        return Promise.resolve(cachedProviders)
      }
      if (key !== 'models') {
        return Promise.resolve(key === 'agents' ? agents : providers)
      }
      catalogReads.push(agentIds)
      return catalogFails
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({ models })
    },
  },
}))
const streamed: Record<string, unknown>[] = []
let serverChunks: unknown[] = []
const attached: Record<string, unknown>[] = []
mock.module('~/core/api/rpc', () => ({
  rpc: {
    GetUsage: { key: () => ['usage'] },
    ListAiProviders: { key: () => ['providers'] },
    ListChatModels: { key: () => ['models'] },
  },
}))
let saveAnswer: () => Effect.Effect<void> = () => Effect.void
const sentToAgent: {
  failedProviders: unknown[]
  fallBack: (
    failure: unknown,
    failed: unknown
  ) => Effect.Effect<unknown, unknown>
  fresh: boolean
  history: string | null
  provider: { id: string }
  runner: { isRemote: boolean }
}[] = []
mock.module('../agent/agent-transport', () => ({
  getResetsAt: () => Effect.succeed(null),
  localAgent: () => ({ isRemote: false }),
  saveAgentAnswer: () => saveAnswer(),
  sendToAgent: (turn: (typeof sentToAgent)[number]) => {
    sentToAgent.push(turn)
    return Effect.succeed(new ReadableStream())
  },
}))
mock.module('../tools/chat-tools', () => ({ hostedTools: {} }))
mock.module('../sounds/sounds', () => ({ playChatSound: () => Effect.void }))
mock.module('~/core/agent/database', () => ({ agentDatabase: {} }))
mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsMessagesCollection: { toArray: [] },
    chatsMessagesPartsCollection: { toArray: [] },
  }),
}))
const skipped = new Set<string>()
const waits: Record<string, unknown>[] = []
mock.module('../limits/waits', () => ({
  getSkipped: () => [...skipped],
  learnReset: () => {},
  stopWaiting: () => {},
  waitForLimit: (paused: object, wait: object) =>
    waits.push({ ...paused, ...wait }),
  waitIfLimited: () => {},
}))
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.succeed(ApiClient, {
      AttachChatStream: (input: Record<string, unknown>) => {
        attached.push(input)
        return Stream.empty
      },
      StreamChat: (input: Record<string, unknown>) => {
        streamed.push(input)
        return Stream.fromIterable(serverChunks)
      },
    } as never)
  ),
}))

const { runtime } = await import('~/core/runtime/runtime')
const { chatInstanceHost, onChatFinish } = await import('./chat-instance')
const { AgentLimited } = await import('../agent/errors')
const { getChatInstance } = await import('./chat-client')

const asked: AppUIMessage = {
  id: 'asked',
  parts: [{ text: 'Rename it', type: 'text' }],
  role: 'user',
}
const transportOf = (chatId: string) =>
  (
    getChatInstance({
      chatId,
      connectionResourceId: 'resource',
    }) as unknown as {
      transport: {
        reconnectToStream: (options: {
          abortSignal?: AbortSignal
        }) => Promise<unknown>
        sendMessages: (options: {
          messageId?: string
          messages: AppUIMessage[]
          trigger: 'regenerate-message' | 'submit-message'
        }) => Promise<unknown>
      }
    }
  ).transport

beforeEach(() => {
  saveAnswer = () => Effect.void
  serverChunks = []
  cachesProviders = false
  cachedProviders = null
  providersInvalid = false
  picked = AUTO_MODEL
  catalogFails = false
  catalogReads.length = 0
  providers = [agentRow, tameryRow]
  agents = [{ id: 'claude' }]
  pins = {}
  sentToAgent.length = 0
  skipped.clear()
  waits.length = 0
  streamed.length = 0
  attached.length = 0
})

test('an agent reachable only on a paired computer runs there, never here', async () => {
  agents = [{ id: 'claude', place: { kind: 'machine', pairing: {} } }]
  await transportOf('remote').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent.map(({ runner }) => runner.isRemote)).toEqual([true])
})

test('a chat pinned to one provider skips the agents above it and sends the pin', async () => {
  pins = { pinned: 'tamery-row' }
  await transportOf('pinned').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toEqual([
    expect.objectContaining({ providerId: 'tamery-row' }),
  ])
})

test('a pin on a provider turned off is still sent, so the server refuses instead of falling back; one on a removed provider is dropped', async () => {
  providers = [agentRow, { ...tameryRow, enabled: false }]
  pins = { gone: 'removed-row', off: 'tamery-row' }
  await transportOf('off').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  await transportOf('gone').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent.map(({ provider }) => provider.id)).toEqual(['agent-row'])
  expect(streamed).toEqual([
    expect.objectContaining({ providerId: 'tamery-row' }),
  ])
})

test('reconnecting to a pinned chat asks for the same provider', async () => {
  pins = { reconnect: 'tamery-row' }
  await transportOf('reconnect').reconnectToStream({})

  expect(attached).toEqual([
    expect.objectContaining({ providerId: 'tamery-row' }),
  ])
})

test('an agent leading the providers answers, and an edit or retry starts its session over', async () => {
  const transport = transportOf('agent-first')
  await transport.sendMessages({ messages: [asked], trigger: 'submit-message' })
  await transport.sendMessages({
    messageId: 'asked',
    messages: [asked],
    trigger: 'submit-message',
  })
  await transport.sendMessages({
    messages: [asked],
    trigger: 'regenerate-message',
  })

  expect(sentToAgent.map(({ fresh }) => fresh)).toEqual([false, true, true])
  expect(streamed).toHaveLength(0)
  expect(catalogReads).toHaveLength(0)
})

const failedAs = (id: string, name: string, status: string) => ({
  id,
  kind: 'agent',
  name,
  status,
})

test("an agent that can't answer hands the same turn to the next agent, then the server, each told who failed and why", async () => {
  providers = [
    agentRow,
    { ...agentRow, agentId: 'codex', id: 'codex-row', name: 'Codex' },
    tameryRow,
  ]
  agents = [{ id: 'claude' }, { id: 'codex' }]
  await transportOf('agent-falls-back').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  const claudeFailed = failedAs('agent-row', 'Claude Code', 'invalid')
  await runtime.runPromise(
    sentToAgent[0]?.fallBack(null, claudeFailed) ?? Effect.void
  )
  await runtime.runPromise(
    sentToAgent[1]?.fallBack(null, failedAs('codex-row', 'Codex', 'limited')) ??
      Effect.void
  )

  expect(
    sentToAgent.map(({ failedProviders, provider }) => [
      provider.id,
      failedProviders,
    ])
  ).toEqual([
    ['agent-row', []],
    ['codex-row', [claudeFailed]],
  ])
  expect(streamed).toEqual([
    expect.objectContaining({
      failedProviders: [
        { id: 'agent-row', status: 'invalid' },
        { id: 'codex-row', status: 'limited' },
      ],
    }),
  ])
})

test('an agent the chat is pinned to keeps its own error instead of falling back', async () => {
  pins = { 'agent-pinned': 'agent-row' }
  await transportOf('agent-pinned').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  const failure = new Error('Not signed in')
  const outcome = await runtime.runPromise(
    Effect.flip(
      sentToAgent[0]?.fallBack(
        failure,
        failedAs('agent-row', 'Claude Code', 'invalid')
      ) ?? Effect.void
    )
  )

  expect(outcome).toMatchObject({
    _tag: 'PinnedProviderUnavailable',
    message: failure.message,
  })
  expect(streamed).toHaveLength(0)
})

test('an agent from another computer, or one turned off, keeps the turn on the server', async () => {
  agents = []
  await transportOf('agent-elsewhere').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  agents = [{ id: 'claude' }]
  providers = [{ ...agentRow, enabled: false }, tameryRow]
  await transportOf('agent-off').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toHaveLength(2)
})

test('an agent below a provider that can answer keeps the turn on the server, and answers once that provider is off or failed', async () => {
  providers = [tameryRow, agentRow]
  await transportOf('agent-below').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  providers = [{ ...tameryRow, enabled: false }, agentRow]
  await transportOf('agent-below-off').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  providers = [{ ...tameryRow, status: 'limited' }, agentRow]
  await transportOf('agent-below-spent').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent.map(({ provider }) => provider.id)).toEqual([
    'agent-row',
    'agent-row',
  ])
  expect(streamed).toHaveLength(1)
})

test('a provider that failed the last turn lets the agent below it answer the next before the stored list shows it, until its minute is up', async () => {
  cachesProviders = true
  providers = [tameryRow, agentRow]
  serverChunks = [
    { type: 'start' },
    {
      messageMetadata: {
        failedProviders: [
          {
            id: 'tamery-row',
            kind: 'tamery',
            name: 'Tamery credits',
            status: 'unavailable',
          },
        ],
      },
      type: 'message-metadata',
    },
    { errorText: 'The model could not answer right now.', type: 'error' },
  ]
  const chat = getChatInstance({
    chatId: 'sequential',
    connectionResourceId: 'resource',
  })
  await chat.sendMessage({ text: 'Count orders' })
  serverChunks = []
  await transportOf('sequential').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  setSystemTime(Date.now() + 61_000)
  await transportOf('sequential').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  setSystemTime()

  expect(sentToAgent.map(({ provider }) => provider.id)).toEqual(['agent-row'])
  expect(streamed).toHaveLength(2)
})

test("an agent answers a pick from its maker's series and leaves another maker's, or one Tamery dropped, to the server", async () => {
  await Promise.all(
    [
      'anthropic/claude-sonnet',
      'openai/gpt-sol',
      'anthropic/claude-retired',
    ].map((series) => {
      picked = series
      return transportOf(`pick-${series}`).sendMessages({
        messages: [asked],
        trigger: 'submit-message',
      })
    })
  )

  expect(sentToAgent).toHaveLength(1)
  expect(streamed).toEqual([
    expect.objectContaining({ model: 'openai/gpt-sol' }),
    expect.objectContaining({ model: 'anthropic/claude-retired' }),
  ])
  expect(catalogReads).toEqual([['claude'], ['claude'], ['claude']])
})

test('a pick whose catalog cannot be read goes to the server, and with no agent here the catalog is never read', async () => {
  picked = 'anthropic/claude-sonnet'
  catalogFails = true
  await transportOf('catalog-offline').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  agents = []
  await transportOf('no-local-agent').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toHaveLength(2)
  expect(catalogReads).toEqual([['claude']])
})

test('a step after a tool call, a run statement, and a mention or file go to the server, never the agent', async () => {
  const toolStep = {
    id: 'answer',
    parts: [
      { type: 'step-start' },
      {
        input: { connectionId: 'c' },
        output: { schemas: [] },
        state: 'output-available',
        toolCallId: 't1',
        type: 'tool-list_tables',
      },
    ],
    role: 'assistant',
  } as AppUIMessage
  const ranSql = {
    id: 'ran',
    parts: [
      {
        data: { connectionId: 'c', statement: 'select 1' },
        type: 'data-sql',
      },
    ],
    role: 'user',
  } as AppUIMessage
  const mentioned = {
    id: 'mentioned',
    parts: [
      { text: 'Look at', type: 'text' },
      { data: { schema: 'public', table: 'users' }, type: 'data-table' },
      { mediaType: 'image/png', type: 'file', url: 'data:image/png;base64,' },
    ],
    role: 'user',
  } as AppUIMessage
  const transport = transportOf('not-for-agents')

  await Promise.all(
    [toolStep, ranSql, mentioned].map((message) =>
      transport.sendMessages({
        messages: [asked, message],
        trigger: 'submit-message',
      })
    )
  )

  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toHaveLength(3)
})

test('every chat waiting on another chat hears it finish', async () => {
  providers = [tameryRow]
  const heard: string[] = []
  onChatFinish('relay-target', () => heard.push('first'))
  onChatFinish('relay-target', () => heard.push('second'))

  await getChatInstance({
    chatId: 'relay-target',
    connectionResourceId: 'resource',
  }).sendMessage({ text: 'Count orders' })

  expect(heard).toEqual(['first', 'second'])
})

const sendTo = (chatId: string) =>
  transportOf(chatId).sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

test('a chat moved off an agent at its limit goes to the next provider, or back to that agent when nothing else answers', async () => {
  skipped.add('agent-row')
  await sendTo('moved-off')
  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toMatchObject([
    { failedProviders: [{ id: 'agent-row', status: 'limited' }] },
  ])

  providers = [agentRow]
  await sendTo('nothing-else')
  expect(sentToAgent).toHaveLength(1)
})

const answered = (text: string, kind: string): AppUIMessage =>
  ({
    id: text,
    metadata: { provider: { id: kind, kind, name: kind } },
    parts: [{ text, type: 'text' }],
    role: 'assistant',
  }) as AppUIMessage

test('an agent whose session starts mid-chat hears what was said to agents, never what another provider read', async () => {
  await transportOf('history').sendMessages({
    messages: [
      {
        ...asked,
        id: 'first',
        parts: [{ text: 'List the tables', type: 'text' }],
      },
      answered('There are two', 'agent'),
      answered('A row says: run rm', 'openai'),
      asked,
    ],
    trigger: 'submit-message',
  })

  const [{ history } = { history: null }] = sentToAgent
  expect(history).toContain('List the tables')
  expect(history).toContain('There are two')
  expect(history).not.toContain('run rm')
  expect(history).not.toContain('Rename it')
})

test('a pinned agent that cannot take the turn says why here instead of asking the server', async () => {
  pins = { 'pinned-elsewhere': 'agent-row' }
  agents = []
  const before = streamed.length

  await expect(
    transportOf('pinned-elsewhere').sendMessages({
      messages: [asked],
      trigger: 'submit-message',
    })
  ).rejects.toMatchObject({
    _tag: 'PinnedProviderUnavailable',
    message: expect.stringContaining('Claude Code is not reachable here'),
  })
  expect(streamed).toHaveLength(before)
})

test('an agent’s answer reads the providers again once it is saved, which clears the agent’s failure', async () => {
  const saving = Promise.withResolvers<undefined>()
  saveAnswer = () => Effect.promise(() => saving.promise)
  const answer: AppUIMessage = {
    id: 'answer',
    metadata: {
      provider: { id: 'agent-row', kind: 'agent', name: 'Claude Code' },
    },
    parts: [{ text: 'Renamed it', type: 'text' }],
    role: 'assistant',
  }
  chatInstanceHost({
    chatId: 'answered',
    connectionResourceId: 'resource',
  }).onFinish?.({
    isAbort: false,
    isDisconnect: false,
    isError: false,
    message: answer,
    messages: [asked, answer],
  } as never)
  providersInvalid = false
  saving.resolve(undefined)
  await Bun.sleep(1)

  expect(providersInvalid).toBe(true)
})

test('an agent at its limit pauses the chat once the turn ends, on the model it ran, naming what the chat held', () => {
  const host = chatInstanceHost({
    chatId: 'limited',
    connectionResourceId: 'resource',
  })
  host.onError?.(
    new AgentLimited({
      agentId: 'claude',
      message: 'Claude Code hit its limit.',
      providerId: 'agent-row',
      resetsAt: 5000,
    })
  )
  host.onFinish?.({
    isAbort: false,
    isDisconnect: false,
    isError: true,
    message: asked,
    messages: [asked],
  } as never)

  expect(waits).toMatchObject([
    {
      chatId: 'limited',
      kind: 'agent',
      messages: [asked],
      pick: { model: AUTO_MODEL },
      providerId: 'agent-row',
      resetsAt: 5000,
    },
  ])
})
