import { expect, test } from 'bun:test'

import { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { ApiClient } from '@tamery/api-contract/client'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { NOT_RESUMED, createToolCallClaims } from './claims'
import type { ChatToolPart } from './tool-part'

const UNREACHABLE = 'Open the desktop app.'
let claimed: boolean | 'fails' = true
const requests: { files?: boolean; toolName: string }[] = []
const runtime = ManagedRuntime.make(
  Layer.succeed(ApiClient, {
    ClaimToolCall: (request: { files?: boolean; toolName: string }) => {
      requests.push(request)
      return claimed === 'fails'
        ? Effect.die('offline')
        : Effect.succeed(claimed)
    },
  } as never)
)
const {
  decidedElsewhereStore,
  heldToolCallsStore,
  toolCallClaims: claims,
} = createToolCallClaims({
  unreachableReason: ({ input }) =>
    Effect.succeed(
      (input as { connectionId: string }).connectionId === 'far'
        ? UNREACHABLE
        : null
    ),
})

const part = (toolCallId: string, type: string, connectionId = 'near') =>
  ({
    input: { connectionId, resource: null, statement: 'select 1' },
    state: 'input-available',
    toolCallId,
    type,
  }) as ChatToolPart
const transcriptOf = (...parts: ChatToolPart[]): AppUIMessage[] => [
  { id: 'step', parts, role: 'assistant' },
]

test('the first decision on a call wins and seeds a reopened chat with the transcript', () => {
  const chat = new Chat<AppUIMessage>({})
  const transcript = transcriptOf(part('first', 'tool-execute'))

  expect(claims.decide(chat, 'first', transcript)).toBe(true)
  expect(chat.messages).toEqual(transcript)
  expect(claims.decide(chat, 'first', transcript)).toBe(false)
})

test('a claim another window won marks the call decided elsewhere', async () => {
  claimed = false

  expect(
    await runtime.runPromise(claims.claim('chat', 'lost', 'execute'))
  ).toBe(false)
  expect(claims.isDecided('lost')).toBe(true)
  expect(decidedElsewhereStore.get().lost).toBe(true)
})

test('a claim request that fails counts as won for a call this window streamed', async () => {
  claimed = 'fails'

  expect(
    await runtime.runPromise(claims.claim('chat', 'offline', 'execute'))
  ).toBe(true)
})

test('a file change is never taken on a claim request that fails, and stays open for Run', async () => {
  claimed = 'fails'
  const chat = new Chat<AppUIMessage>({})
  claims.decide(chat, 'save', transcriptOf(part('save', 'tool-edit_file')))

  expect(
    await runtime.runPromise(claims.claim('chat', 'save', 'edit_file', true))
  ).toBe(false)
  expect(claims.isDecided('save')).toBe(false)
  expect(decidedElsewhereStore.get().save).toBeUndefined()
  claimed = true
})

test('only a claim for a file tool says this window runs file tools', async () => {
  requests.length = 0
  await runtime.runPromise(claims.claim('chat', 'edit', 'edit_file'))
  await runtime.runPromise(claims.claim('chat', 'run', 'execute'))

  expect(requests.map(({ files, toolName }) => [toolName, files])).toEqual([
    ['edit_file', true],
    ['execute', false],
  ])
})

test('a read this app cannot reach is held with its reason and stays undecided', async () => {
  claimed = true

  expect(
    await runtime.runPromise(
      claims.claimRead('chat', 'resource', {
        input: { connectionId: 'far' },
        toolCallId: 'far-read',
        toolName: 'query',
      })
    )
  ).toBe(false)
  expect(heldToolCallsStore.get()['far-read']).toBe(UNREACHABLE)
  expect(claims.isDecided('far-read')).toBe(false)

  claims.release(['far-read'])
  expect(heldToolCallsStore.get()).not.toHaveProperty('far-read')
})

test('a takeover never resumes a step that does more than read', async () => {
  const chat = new Chat<AppUIMessage>({})
  const spawned = part('spawned', 'tool-spawn_agent')

  expect(
    await runtime.runPromise(
      claims.resume({
        chat,
        connectionResourceId: 'resource',
        part: spawned,
        transcript: transcriptOf(spawned),
      })
    )
  ).toBeNull()
  expect(heldToolCallsStore.get().spawned).toBe(NOT_RESUMED)
})

test('a takeover resumes a read whose claim it wins', async () => {
  claimed = true
  const chat = new Chat<AppUIMessage>({})
  const read = part('orphan', 'tool-query')

  expect(
    await runtime.runPromise(
      claims.resume({
        chat,
        connectionResourceId: 'resource',
        part: read,
        transcript: transcriptOf(read),
      })
    )
  ).toMatchObject({ toolCallId: 'orphan', toolName: 'query' })
  expect(claims.isDecided('orphan')).toBe(true)
})
