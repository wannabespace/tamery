import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { AUTO_MODEL } from '@tamery/ai/models/list'

Object.assign(globalThis, { window: { electron: {} } })
mock.module('../stores', () => ({
  chatModelOptionsValue: { get: () => ({}) },
  chatModelValue: { get: () => AUTO_MODEL },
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
mock.module('~/core/user/ai-providers', () => ({
  aiProvidersQueryOptions: { queryKey: ['providers'] },
}))
mock.module('../agent/agents', () => ({
  agentsQuery: { queryKey: ['agents'] },
}))
mock.module('~/lib/query-client', () => ({
  queryClient: {
    ensureQueryData: ({ queryKey }: { queryKey: string[] }) =>
      Promise.resolve(queryKey[0] === 'agents' ? agents : providers),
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
  fallBack: () => Promise<unknown>
  fresh: boolean
  provider: { id: string }
}[] = []
mock.module('../agent/agent-transport', () => ({
  saveAgentAnswer: () => Promise.resolve(),
  sendToAgent: (turn: (typeof sentToAgent)[number]) => {
    sentToAgent.push(turn)
    return new ReadableStream()
  },
}))
mock.module('../approval/auto-approval', () => ({ autoApprove: () => {} }))
mock.module('../tools/chat-tools', () => ({ chatToolRuns: {} }))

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
  await sentToAgent[0]?.fallBack()

  expect(streamed).toEqual([
    expect.objectContaining({ fellBackFrom: ['agent-row'] }),
  ])
})

test('a provider ahead of the agent, or an agent from another computer, keeps the turn on the server', async () => {
  providers = [tameryRow, agentRow]
  await transportOf('tamery-first').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })
  providers = [agentRow, tameryRow]
  agents = []
  await transportOf('agent-elsewhere').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(sentToAgent).toHaveLength(0)
  expect(streamed).toHaveLength(2)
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
