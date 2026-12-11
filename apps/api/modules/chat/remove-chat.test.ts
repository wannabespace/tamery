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

import { AgentHosts } from './agent-hosts'
import { AgentRelay } from './agent-relay'
import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { chatHandlers } from './handlers'
import { ChatPersist } from './persist'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

const steps: string[] = []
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
          markStopped: ({ chatId }: { chatId: string }) =>
            Effect.sync(() => steps.push(`flag ${chatId}`)),
        } as never),
        Layer.succeed(ChatSession, {} as never),
        Layer.succeed(ChatStream, {
          stop: (chatId: string) =>
            Effect.sync(() => steps.push(`stop ${chatId}`)),
        } as never),
        Layer.succeed(ChatTurn, {} as never),
        Layer.succeed(Db, {
          delete: () => ({
            where: () => Effect.sync(() => steps.push('delete')),
          }),
          select: () => ({
            from: () => ({
              where: () => Effect.succeed([{ id: 'chat' }, { id: 'subagent' }]),
            }),
          }),
        } as never),
        Layer.succeed(McpServers, {} as never),
        Layer.succeed(Publisher, (() => ({
          publish: () => Effect.sync(() => steps.push('publish')),
        })) as never),
        Layer.succeed(CurrentSession, { user: { id: 'user' } } as never)
      )
    )
  )
)

test('deleting a working chat stops its turn and its subagents before the delete', async () => {
  await runtime.runPromise(
    Effect.flatMap(ChatRpcs.accessHandler('RemoveChat'), (handler) =>
      handler({ id: '0190a000-0000-7000-8000-000000000001' }, call)
    )
  )

  expect(steps.slice(0, 4).toSorted()).toEqual([
    'flag chat',
    'flag subagent',
    'stop chat',
    'stop subagent',
  ])
  expect(steps.slice(4)).toEqual(['delete', 'publish'])
})
