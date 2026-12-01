import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { AUTO_MODEL } from '@tamery/ai/models/list'
import { Effect, Layer, ManagedRuntime } from 'effect'

Object.assign(globalThis, { window: { electron: {} } })
let picked: string = AUTO_MODEL
mock.module('../stores', () => ({
  chatModelOptionsValue: { get: () => ({}) },
  chatModelValue: { get: () => picked },
  unreadChatsValue: { set: () => {} },
}))

const agentRow = {
  agentId: 'claude',
  enabled: true,
  family: 'Anthropic',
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
  { provider: 'Anthropic', series: 'anthropic/claude-sonnet' },
  { provider: 'OpenAI', series: 'openai/gpt-sol' },
]
mock.module('~/core/user/ai-providers', () => ({
  aiProvidersQueryOptions: { queryKey: ['providers'] },
}))
mock.module('../agent/agents', () => ({
  agentsQuery: { queryKey: ['agents'] },
}))
mock.module('../model/chat-models', () => ({
  chatModelsQuery: () => ({ queryKey: ['models'] }),
}))
mock.module('~/lib/query-client', () => ({
  queryClient: {
    query: ({ queryKey }: { queryKey: string[] }) =>
      Promise.resolve(
        { agents, models: { models } }[queryKey[0] ?? ''] ?? providers
      ),
  },
}))
const noAnswer = async function* noAnswer() {}
const streamed: Record<string, unknown>[] = []
mock.module('~/lib/orpc', () => ({
  orpc: {
    ai: {
      stream: {
        call: (input: Record<string, unknown>) => {
          streamed.push(input)
          return Promise.resolve(noAnswer())
        },
      },
    },
  },
}))
const sentToAgent: {
  fallBack: () => Effect.Effect<unknown, unknown>
  fresh: boolean
  provider: { id: string }
}[] = []
mock.module('../agent/agent-transport', () => ({
  saveAgentAnswer: () => Effect.void,
  sendToAgent: (turn: (typeof sentToAgent)[number]) => {
    sentToAgent.push(turn)
    return Effect.succeed(new ReadableStream())
  },
}))
mock.module('../approval/auto-approval', () => ({ autoApprove: () => {} }))
mock.module('../tools/chat-tools', () => ({ chatToolRuns: {} }))
mock.module('~/lib/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))

const { getChatInstance, onChatFinish } = await import('./chat-instance')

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
        sendMessages: (options: {
          messageId?: string
          messages: AppUIMessage[]
          trigger: 'regenerate-message' | 'submit-message'
        }) => Promise<unknown>
      }
    }
  ).transport

beforeEach(() => {
  picked = AUTO_MODEL
  providers = [agentRow, tameryRow]
  agents = [{ id: 'claude' }]
  sentToAgent.length = 0
  streamed.length = 0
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
})

test("an agent that can't answer hands the same turn to the server, naming itself", async () => {
  await transportOf('agent-falls-back').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  await Effect.runPromise(sentToAgent[0]?.fallBack() ?? Effect.void)

  expect(streamed).toEqual([
    expect.objectContaining({ fellBackFrom: ['agent-row'] }),
  ])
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
