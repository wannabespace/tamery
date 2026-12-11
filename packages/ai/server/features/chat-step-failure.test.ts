import { beforeEach, expect, mock, test } from 'bun:test'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { APICallError } from 'ai'
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test'
import { Effect } from 'effect'

import type { ChatProvider } from '../models/own-key'
import type { ChatStepInput } from './chat-step'

let responseHeaders: Record<string, string> = {}
const limited = () =>
  new APICallError({
    message: 'limit',
    requestBodyValues: {},
    responseHeaders,
    statusCode: 429,
    url: 'https://provider.test',
  })

let calls = 0
let parts: unknown[] | null = null
mock.module('../models/own-key', () => ({
  chatModelFor: () =>
    new MockLanguageModelV4({
      doStream: () => {
        calls += 1
        return parts
          ? Promise.resolve({
              stream: convertArrayToReadableStream(parts as never[]),
            })
          : Promise.reject(limited())
      },
    }),
}))
const { streamChatStep } = await import('./chat-step')

const START = [
  { type: 'stream-start', warnings: [] },
  { id: 't', type: 'text-start' },
  { delta: 'Half', id: 't', type: 'text-delta' },
]

const FINISH = {
  finishReason: { raw: 'error', unified: 'error' },
  type: 'finish',
  usage: {
    inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 10, total: 10 },
    outputTokens: { reasoning: 0, text: 5, total: 5 },
  },
}

const answer = async () => {
  const failed: unknown[] = []
  const ended: unknown[] = []
  const provider: ChatProvider = {
    id: 'claude-row',
    key: { key: 'key', provider: 'claude' },
    kind: 'claude',
    name: 'Claude',
    status: null,
  }
  const stream = await streamChatStep({
    abortSignal: new AbortController().signal,
    admit: () => Effect.succeed(true),
    candidates: [
      { effort: 'medium', model: 'anthropic/claude-sonnet-5.5', provider },
    ],
    connection: {
      id: 'c',
      memory: '',
      name: 'db',
      resource: null,
      safeEntries: [],
      type: ConnectionType.Postgres,
    },
    failedProviders: [],
    messages: [
      { id: 'm1', parts: [{ text: 'hi', type: 'text' }], role: 'user' },
    ],
    onEnd: (message) => Effect.sync(() => ended.push(message)),
    onError: () => 'error',
    onProviderFailed: ({ id }, _error, status) => failed.push([id, status]),
    telemetry: () => ({}),
  } satisfies ChatStepInput)
  return { chunks: await Array.fromAsync(stream), ended, failed }
}

beforeEach(() => {
  calls = 0
  parts = null
  responseHeaders = {}
})

test.each([
  ['an API error', limited()],
  ["OpenRouter's own error inside its stream", { code: 429, message: 'x' }],
])(
  'a limit hit mid-answer, as %s, is recorded and reaches the window before the error',
  async (_, error) => {
    parts = [...START, { error, type: 'error' }, FINISH]

    const { chunks, failed } = await answer()

    expect(failed).toEqual([['claude-row', 'limited']])
    const errorAt = chunks.findIndex(({ type }) => type === 'error')
    expect(chunks.slice(0, errorAt)).toContainEqual({
      messageMetadata: {
        failedProviders: [
          {
            id: 'claude-row',
            kind: 'claude',
            name: 'Claude',
            status: 'limited',
          },
        ],
      },
      type: 'message-metadata',
    })
  }
)

test("a tool call the model got wrong mid-answer is not its provider's failure", async () => {
  parts = [
    ...START,
    {
      input: 'not json',
      toolCallId: 'call',
      toolName: 'list_tables',
      type: 'tool-call',
    },
    FINISH,
  ]

  const { failed } = await answer()

  expect(failed).toEqual([])
})

test('a rate limit on the only provider is retried before it fails, and tells the reset its provider sent', async () => {
  responseHeaders = { 'retry-after': '0' }
  const { chunks, failed } = await answer()

  expect(calls).toBe(3)
  expect(failed).toEqual([['claude-row', 'limited']])
  expect(chunks).toContainEqual({
    messageMetadata: {
      failedProviders: [
        expect.objectContaining({ resetsAt: expect.any(Number) }),
      ],
    },
    type: 'message-metadata',
  })
})
