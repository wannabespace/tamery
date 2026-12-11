import { expect, test } from 'bun:test'

import { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { ApiClient } from '@tamery/api-contract/client'
import type { UIMessageChunk } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { createToolCallClaims } from './claims'
import { UNSUPPORTED, createChatToolRuns } from './tool-runs'

const runtime = ManagedRuntime.make(
  Layer.succeed(ApiClient, {
    ClaimToolCall: () => Effect.succeed(true),
  } as never)
)
const { toolCallClaims } = createToolCallClaims({
  unreachableReason: () => Effect.succeed(null),
})
const toolRuns = createChatToolRuns({
  claims: toolCallClaims,
  host: {
    capture: () => {},
    checkWrite: () => Effect.void,
    isOwnConnection: () => true,
    logged: (_tool, _input, run) => run,
    prepareRead: () =>
      Effect.succeed({
        run: Effect.succeed([
          { affectedRows: null, columns: ['n'], rows: [[1]], truncated: false },
        ]),
      }),
    prepareWrite: () => Effect.succeed({ run: Effect.succeed([]) }),
    providerId: () => Effect.succeed(undefined),
    refused: () => Effect.void,
    resumed: () => {},
    tools: {},
  },
})

const toolCall = (toolName: string, toolCallId: string, input: unknown) =>
  [
    { type: 'start' },
    { type: 'start-step' },
    { input, toolCallId, toolName, type: 'tool-input-available' },
    { type: 'finish-step' },
    { type: 'finish' },
  ] as UIMessageChunk[]

const done = [
  { type: 'start' },
  { type: 'start-step' },
  { id: 't', type: 'text-start' },
  { delta: 'Done.', id: 't', type: 'text-delta' },
  { id: 't', type: 'text-end' },
  { type: 'finish-step' },
  { type: 'finish' },
] as UIMessageChunk[]

const createChat = (chunks: UIMessageChunk[]) => {
  let sent = 0
  const chat: Chat<AppUIMessage> = new Chat<AppUIMessage>({
    onToolCall: ({ toolCall: call }) => {
      void runtime.runPromise(toolRuns.answer(chat, call, 'resource'))
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    transport: {
      reconnectToStream: () => Promise.resolve(null),
      sendMessages: () => {
        sent += 1
        return Promise.resolve(
          new ReadableStream<UIMessageChunk>({
            start: (controller) => {
              for (const chunk of sent === 1 ? chunks : done) {
                controller.enqueue(chunk)
              }
              controller.close()
            },
          })
        )
      },
    },
  })
  return chat
}

test('a tool the host does not run answers with a refusal, not silence', async () => {
  const chat = createChat(
    toolCall('open_table', 'open', {
      connectionId: 'connection',
      resource: null,
      schema: 'public',
      table: 'orders',
    })
  )

  await chat.sendMessage({ text: 'Show orders' })
  await Bun.sleep(10)

  expect(
    chat.messages[1]?.parts.find((part) => part.type.startsWith('tool-'))
  ).toMatchObject({
    errorText: UNSUPPORTED,
    state: 'output-error',
    toolCallId: 'open',
  })
})

test('a read runs through the host and answers once', async () => {
  const chat = createChat(
    toolCall('query', 'read', {
      connectionId: 'connection',
      resource: null,
      statement: 'select 1',
    })
  )

  await chat.sendMessage({ text: 'Count' })
  await Bun.sleep(10)

  expect(
    chat.messages[1]?.parts.find((part) => part.type.startsWith('tool-'))
  ).toMatchObject({
    output: [{ columns: ['n'], rows: [[1]] }],
    state: 'output-available',
    toolCallId: 'read',
  })
})
