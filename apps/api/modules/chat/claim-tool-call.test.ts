import { expect, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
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

let stopped = false
const claims: { resumes: boolean; windowId: string }[] = []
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
        Layer.succeed(AiProviders, {} as never),
        Layer.succeed(Credits, {} as never),
        Layer.succeed(Attachments, {} as never),
        Layer.succeed(BackgroundWork, {} as never),
        Layer.succeed(ChatCompaction, {} as never),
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
        Layer.succeed(ChatTurn, {} as never),
        Layer.succeed(Db, {} as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        permissions.layer({ ai: { chat: { use: true } } } as never),
        Layer.succeed(CurrentSession, { user: { id: 'user' } } as never)
      )
    )
  )
)

const claim = (
  toolName: string,
  byUser: boolean,
  windowId = '0190a000-0000-7000-8000-000000000002',
  files?: boolean,
  commands?: boolean
) =>
  runtime.runPromise(
    Effect.flatMap(ChatRpcs.accessHandler('ClaimToolCall'), (handler) =>
      handler(
        {
          byUser,
          chatId: '0190a000-0000-7000-8000-000000000001',
          commands,
          files,
          toolCallId: 'call-1',
          toolName,
          windowId,
        },
        call
      )
    )
  )

test('a window too old for file tools never takes a file call, so it cannot refuse it', async () => {
  stopped = false
  claims.length = 0

  const tools = ['read_file', 'edit_file', 'delete_file']
  expect(await Promise.all(tools.map((tool) => claim(tool, true)))).toEqual([
    false,
    false,
    false,
  ])
  expect(
    await Promise.all(tools.map((tool) => claim(tool, true, undefined, true)))
  ).toEqual([true, true, true])
  expect(claims).toHaveLength(3)
})

test('a window too old for commands never takes a command, even one with file tools', async () => {
  stopped = false
  claims.length = 0

  expect(await claim('run_command', true, undefined, true)).toBe(false)
  expect(await claim('run_command', true, undefined, true, true)).toBe(true)
  expect(claims).toHaveLength(1)
})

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
