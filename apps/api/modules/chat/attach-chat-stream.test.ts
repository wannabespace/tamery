import { expect, mock, test } from 'bun:test'

import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'
import { Headers } from 'effect/http'
import { Rpc, RpcMessage } from 'effect/rpc'

import { AiProviders, Credits } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'

import { AgentHosts } from './agent-hosts'
import { AgentRelay } from './agent-relay'
import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { chatHandlers } from './handlers'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

let last: unknown = null
let payer: unknown = {}
const payFor = mock(() => Effect.sync(() => payer))
const start = mock(() => Effect.succeed(null))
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
        Layer.succeed(AiProviders, { payFor } as never),
        Layer.succeed(Credits, {} as never),
        Layer.succeed(Attachments, {} as never),
        Layer.succeed(BackgroundWork, {} as never),
        Layer.succeed(ChatCompaction, {} as never),
        Layer.succeed(ChatPersist, {} as never),
        Layer.succeed(ChatSession, {
          ensureChat: () => Effect.succeed({ compactPercent: null }),
          owned: () => Effect.succeed({ connectionResourceId: 'resource' }),
        } as never),
        Layer.succeed(ChatStream, {
          resume: () => Effect.succeed(null),
        } as never),
        Layer.succeed(ChatTurn, { start } as never),
        Layer.succeed(Db, {
          query: {
            chatsMessages: { findFirst: () => Effect.sync(() => last) },
          },
        } as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({})) as never),
        Layer.succeed(AiAccess, {
          aiProviders: null,
          subscription: null,
        } as never),
        Layer.succeed(CurrentSession, { user: { id: 'member' } } as never)
      )
    )
  )
)

const attach = (providerId?: string) => {
  payFor.mockClear()
  start.mockClear()
  return runtime.runPromise(
    Stream.runCollect(
      Stream.unwrap(
        Effect.map(ChatRpcs.accessHandler('AttachChatStream'), (handler) => {
          const result = handler(
            {
              chatId: '0190a000-0000-7000-8000-000000000001',
              ...(providerId && { providerId }),
            },
            call
          )
          return Stream.isStream(result) ? result : Stream.die('queue')
        })
      )
    )
  )
}

test('a question a coding agent took never restarts on the server', async () => {
  last = {
    metadata: { provider: { id: 'agent', kind: 'agent', name: 'Codex' } },
    role: 'user',
  }

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
})

test('a question no agent took restarts on the server', async () => {
  last = { metadata: null, role: 'user' }

  await attach()
  expect(start).toHaveBeenCalledTimes(1)
})

test('a pinned chat restarts only through its provider', async () => {
  last = { metadata: null, role: 'user' }
  const pinnedId = '0190a000-0000-7000-8000-000000000003'

  await attach(pinnedId)
  expect(payFor).toHaveBeenCalledWith(expect.anything(), pinnedId)
})

test('an unanswered question nobody can pay for fails like a sent one', async () => {
  last = { metadata: null, role: 'user' }
  payer = null

  await expect(attach()).rejects.toMatchObject({ _tag: 'AiBudgetSpent' })
  expect(start).not.toHaveBeenCalled()
  payer = {}
})

test('an answered chat restarts nothing and asks nobody to pay', async () => {
  last = { metadata: null, role: 'assistant' }

  expect(await attach()).toEqual([])
  expect(payFor).not.toHaveBeenCalled()
})
