import { expect, mock, test } from 'bun:test'

import type { ChatStream as ChatStreamTag } from '@tamery/ai/features'
import { Context, Effect, Layer, ManagedRuntime } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { permissions } from '~/rpc/permissions'

import type { ChatPersist as ChatPersistTag } from '../../persist'
import type { ChatSession as ChatSessionTag } from '../../session'

const ChatStream = Context.Service<never, never>()(
  'ai/ChatStream'
) as unknown as typeof ChatStreamTag
const ChatPersist = Context.Service<never, never>()(
  'chat/ChatPersist'
) as unknown as typeof ChatPersistTag
const ChatSession = Context.Service<never, never>()(
  'chat/ChatSession'
) as unknown as typeof ChatSessionTag
mock.module('@tamery/ai/features', () => ({ ChatStream }))
mock.module('../../persist', () => ({ ChatPersist }))
mock.module('../../session', () => ({ ChatSession }))

let stopped = false
const claims: { resumes: boolean; windowId: string }[] = []
const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    permissions.layer({ ai: { chat: { use: true } } } as never),
    Layer.succeed(ChatPersist, {
      isStopped: () => Effect.sync(() => stopped),
    } as never),
    Layer.succeed(ChatSession, {
      owned: () => Effect.succeed({ connectionResourceId: 'resource' }),
    } as never),
    Layer.succeed(ChatStream, {
      claimToolCall: (data: { resumes: boolean; windowId: string }) =>
        Effect.sync(() => claims.push(data)).pipe(Effect.as(true)),
    } as never),
    Layer.succeed(CurrentSession, { user: { id: 'user' } } as never)
  )
)

const { claimToolCall } = await import('./claim-tool-call')

const claim = (
  toolName: string,
  byUser: boolean,
  windowId = '0190a000-0000-7000-8000-000000000002'
) =>
  runtime.runPromise(
    claimToolCall({
      byUser,
      chatId: '0190a000-0000-7000-8000-000000000001',
      toolCallId: 'call-1',
      toolName,
      windowId,
    })
  )

test('after Stop only the user takes a change or a question, while a read is still claimed', async () => {
  stopped = true

  expect(await claim('execute', false)).toBe(false)
  expect(await claim('ask_user', false)).toBe(false)
  expect(await claim('execute', true)).toBe(true)
  expect(await claim('query', false)).toBe(true)

  stopped = false
  expect(await claim('execute', false)).toBe(true)
})

test("after Stop only the user's Run or Decline takes an MCP call, and it resumes the turn", async () => {
  claims.length = 0
  stopped = true

  expect(await claim('mcp__0a1b2c3d__search_issues', false)).toBe(false)
  expect(await claim('mcp__0a1b2c3d__search_issues', true)).toBe(true)

  stopped = false
  expect(claims.map(({ resumes }) => resumes)).toEqual([true])
})

test("only the user's own claim taken after Stop resumes the turn, never an Auto window's claim from before it", async () => {
  const auto = '0190a000-0000-7000-8000-00000000000b'
  const user = '0190a000-0000-7000-8000-00000000000a'
  claims.length = 0

  stopped = false
  await claim('execute', false, auto)
  await claim('execute', true, user)
  stopped = true
  await claim('execute', true, user)
  await claim('query', true, user)

  expect(claims.map(({ resumes, windowId }) => [windowId, resumes])).toEqual([
    [auto, false],
    [user, false],
    [user, true],
    [user, false],
  ])
})
