import { expect, test } from 'bun:test'

import { ApiClient } from '@tamery/api-contract/client'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { createChatClient } from './client'

const createClient = () => {
  const client = createChatClient({
    approvalMode: () => 'ask',
    beforeRun: () => Effect.void,
    cachedChats: 2,
    capture: () => {},
    checkWrite: () => Effect.void,
    files: null,
    instance: () => ({
      local: () => Promise.resolve({}),
      modelPick: (model = 'auto') => ({ model }),
      providerId: () => Effect.succeed(undefined),
    }),
    isOwnConnection: () => true,
    logged: (_tool, _input, run) => run,
    prepareRead: () => Effect.succeed({ run: Effect.succeed([]) }),
    prepareWrite: () => Effect.die('unused'),
    providerId: () => Effect.succeed(undefined),
    refused: () => Effect.void,
    resumed: () => {},
    runtime: ManagedRuntime.make(Layer.succeed(ApiClient, {} as never)),
    tools: {},
    unreachableReason: () => Effect.succeed(null),
  })
  const open = (chatId: string) =>
    client.getChatInstance({ chatId, connectionResourceId: 'resource' })
  return { client, open }
}

test('past the cache size the least recently opened idle chat is freed with its stop', () => {
  const { client, open } = createClient()
  const first = open('first')
  const second = open('second')
  client.toolRuns.stop('second')
  open('first')
  open('third')

  expect(client.toolRuns.isStopped('second')).toBe(false)
  expect(open('first')).toBe(first)
  expect(open('second')).not.toBe(second)
})

test('a chat with a pending call is never freed', () => {
  const { open } = createClient()
  const pending = open('pending')
  pending.messages = [
    {
      id: 'step',
      parts: [
        {
          input: {
            connectionId: 'connection',
            resource: null,
            statement: 'select 1',
          },
          state: 'input-available',
          toolCallId: 'read',
          type: 'tool-query',
        },
      ],
      role: 'assistant',
    },
  ]
  open('second')
  open('third')

  expect(open('pending')).toBe(pending)
})
